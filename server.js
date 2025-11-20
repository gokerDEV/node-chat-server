require("dotenv").config();
const express = require("express");
const http = require("http");
const fs = require("fs");
const path = require("path");
const helmet = require("helmet");
const mongoose = require("mongoose");
const { connectDatabase } = require("./config/database");
const { connectRabbitMQ, closeRabbitMQ } = require("./config/rabbitmq");
const { initializeElasticsearchIndex } = require("./config/elasticsearch");
const { disconnectRedis } = require("./config/redis");
const { validateEnv } = require("./config/env");
const logger = require("./config/logger");
const errorHandler = require("./middleware/errorHandler");
const { generalRateLimiter } = require("./middleware/rateLimiter");
const correlationIdMiddleware = require("./middleware/correlationId");
const Sentry = require("@sentry/node");
const SocketService = require("./services/SocketService");
const QueueService = require("./services/QueueService");
const SearchRepository = require("./repositories/SearchRepository");
const ConversationRepository = require("./repositories/ConversationRepository");
const { startPlannerJob } = require("./jobs/planner");
const { startProducerJob } = require("./jobs/producer");
const { startConsumer } = require("./jobs/consumer");
const {
  startOutboxPoller,
  startOutboxCleanup,
} = require("./jobs/outboxPoller");

const AuthService = require("./services/AuthService");
const createInternalRoutes = require("./routes/internal");
const JobController = require("./controllers/JobController");

const authService = new AuthService();
const socketService = new SocketService(authService);
authService.socketService = socketService; // Set the socketService reference after creation
const queueService = new QueueService();

// Create controllers and routes that depend on socketService
const jobController = new JobController(socketService);
const internalRoutes = createInternalRoutes(socketService);

const app = express();
const server = http.createServer(app);

// Trust proxy for correct IP detection behind BFF/proxy
app.set("trust proxy", 1);

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    tracesSampleRate: 1.0,
  });

  app.use(Sentry.Handlers.requestHandler());
  app.use(Sentry.Handlers.tracingHandler());
}

app.use(helmet());
app.use(correlationIdMiddleware);
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));
app.use(generalRateLimiter);

app.get("/health", (req, res) => {
  res.json({
    success: true,
    data: {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
  });
});

const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger");

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/user");
const conversationRoutes = require("./routes/conversations");
const messageRoutes = require("./routes/messages");
const debugRoutes = require("./routes/debug");
const internalAuth = require("./middleware/internalAuth");

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/api-docs.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.send(swaggerSpec);
});

const asyncApiPath = path.join(__dirname, "asyncapi.yaml");
let asyncApiSpec = null;

app.get("/asyncapi.yaml", (req, res) => {
  try {
    if (!asyncApiSpec) {
      throw new Error("AsyncAPI specification not loaded");
    }
    res.setHeader("Content-Type", "application/x-yaml");
    res.send(asyncApiSpec);
  } catch (error) {
    logger.error("Error serving asyncapi.yaml:", error);
    res.status(500).json({
      success: false,
      error: "Failed to load AsyncAPI specification",
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/debug", debugRoutes);
app.use("/api/internal", internalRoutes);

// Root-level job routes (protected by internal auth)
app.post(
  "/jobs/planner",
  internalAuth,
  jobController.triggerPlanner.bind(jobController)
);
app.post(
  "/jobs/planner/",
  internalAuth,
  jobController.triggerPlanner.bind(jobController)
);

if (process.env.SENTRY_DSN) {
  app.use(Sentry.Handlers.errorHandler());
}

app.use(errorHandler);

const PORT = process.env.PORT || 3000;

// Store references for graceful shutdown
let plannerTask = null;
let producerTask = null;
let outboxPollerTask = null;
let outboxCleanupTask = null;
let isShuttingDown = false;

const gracefulShutdown = async (signal) => {
  if (isShuttingDown) {
    logger.warn("Shutdown already in progress, forcing exit");
    process.exit(1);
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, starting graceful shutdown...`);

  const shutdownTimeout = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 30000);

  try {
    // Stop accepting new HTTP requests
    server.close(() => {
      logger.info("HTTP server closed");
    });

    // Close Socket.IO server
    try {
      const io = socketService.getIO();
      if (io) {
        io.close();
        logger.info("Socket.IO server closed");
      }
    } catch (error) {
      logger.error("Error closing Socket.IO server:", error);
    }

    // Stop cron jobs
    if (plannerTask) {
      plannerTask.stop();
      logger.info("Planner cron job stopped");
    }
    if (producerTask) {
      producerTask.stop();
      logger.info("Producer cron job stopped");
    }
    if (outboxPollerTask) {
      outboxPollerTask.stop();
      logger.info("Outbox poller cron job stopped");
    }
    if (outboxCleanupTask) {
      outboxCleanupTask.stop();
      logger.info("Outbox cleanup cron job stopped");
    }

    // Stop consumer
    try {
      await queueService.stopAllConsumers();
      logger.info("Queue consumers stopped");
    } catch (error) {
      logger.error("Error stopping queue consumers:", error);
    }

    // Close MongoDB connection
    try {
      await mongoose.connection.close();
      logger.info("MongoDB connection closed");
    } catch (error) {
      logger.error("Error closing MongoDB connection:", error);
    }

    // Close Redis connection
    try {
      await disconnectRedis();
      logger.info("Redis connection closed");
    } catch (error) {
      logger.error("Error closing Redis connection:", error);
    }

    // Close RabbitMQ connection
    try {
      await closeRabbitMQ();
      logger.info("RabbitMQ connection closed");
    } catch (error) {
      logger.error("Error closing RabbitMQ connection:", error);
    }

    clearTimeout(shutdownTimeout);
    logger.info("Graceful shutdown completed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during graceful shutdown:", error);
    clearTimeout(shutdownTimeout);
    process.exit(1);
  }
};

const startServer = async () => {
  try {
    // Validate environment variables before starting any connections
    validateEnv();

    // Load AsyncAPI spec asynchronously
    try {
      asyncApiSpec = await fs.promises.readFile(asyncApiPath, "utf8");
      logger.info("AsyncAPI specification loaded successfully");
    } catch (error) {
      logger.error("Error reading asyncapi.yaml at startup:", error);
    }

    await connectDatabase();
    await connectRabbitMQ();
    await initializeElasticsearchIndex();

    socketService.initialize(server);

    // Planner job is now triggered via internal API endpoint instead of cron
    // plannerTask = startPlannerJob(socketService);
    producerTask = startProducerJob(socketService);
    outboxPollerTask = startOutboxPoller();
    outboxCleanupTask = startOutboxCleanup();

    // Create dependencies for consumer
    const searchRepository = new SearchRepository();
    const conversationRepository = new ConversationRepository();
    await startConsumer(
      socketService,
      queueService,
      searchRepository,
      conversationRepository
    );

    server.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
    });

    // Register graceful shutdown handlers
    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));

    // Handle uncaught exceptions and unhandled rejections
    process.on("uncaughtException", (error) => {
      logger.error("Uncaught Exception:", error);
      gracefulShutdown("uncaughtException");
    });

    process.on("unhandledRejection", (reason, promise) => {
      logger.error("Unhandled Rejection at:", promise, "reason:", reason);
      gracefulShutdown("unhandledRejection");
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();

module.exports = app;
