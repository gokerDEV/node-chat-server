const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const cookie = require("cookie");
const { getRedisClient } = require("../config/redis");
const RedisService = require("./RedisService");
const logger = require("../config/logger");
const { generateCorrelationId } = require("../config/logger");

// Import socket event handlers
const messageHandler = require("../socket/handlers/messageHandler");
const roomHandler = require("../socket/handlers/roomHandler");
const typingHandler = require("../socket/handlers/typingHandler");
const presenceHandler = require("../socket/handlers/presenceHandler");

/**
 * Type definitions for Socket.IO event payloads.
 * @typedef {import('../types/asyncapi-types/UserOnlinePayload').UserOnlinePayload} UserOnlinePayload
 */

class SocketService {
  constructor(authService) {
    if (!authService) {
      throw new Error("AuthService is required for SocketService");
    }
    this.io = null;
    this.pubClient = null;
    this.subClient = null;
    this.authService = authService;
    this.redisService = new RedisService();
  }

  initialize(server) {
    const { getEnv } = require("../config/env");
    const env = getEnv();

    this.io = new Server(server, {
      cors: {
        origin: env.CORS_ORIGIN,
        credentials: true,
        methods: ["GET", "POST"],
      },
    });

    // Configure Redis adapter for horizontal scaling
    // We use duplicate connections to ensure Socket.IO's internal Pub/Sub traffic
    // does not block the main application Redis client (which is single-threaded).
    this.pubClient = getRedisClient().duplicate();
    this.subClient = getRedisClient().duplicate();

    // CRITICAL: Attach error handlers to independent clients.
    // Without this, a Redis error here would be an "Unhandled Error" and crash the process.
    this.pubClient.on("error", (err) =>
      logger.error("Socket.IO Redis Pub Client Error:", err)
    );
    this.subClient.on("error", (err) =>
      logger.error("Socket.IO Redis Sub Client Error:", err)
    );

    this.io.adapter(createAdapter(this.pubClient, this.subClient));

    this.io.use(async (socket, next) => {
      try {
        // 1. Try getting token from standard Auth header or query (backward compatibility)
        let token =
          socket.handshake.auth?.token || socket.handshake.query?.token;

        // 2. If no header, try reading from the Secure Cookie (BFF Pattern)
        if (!token && socket.handshake.headers.cookie) {
          const cookies = cookie.parse(socket.handshake.headers.cookie);
          token = cookies.accessToken;
        }

        if (!token) {
          return next(new Error("Authentication error: Token required"));
        }

        const isBlacklisted = await this.redisService.isTokenBlacklisted(token);
        if (isBlacklisted) {
          return next(new Error("Authentication error: Token revoked"));
        }

        const decoded = this.authService.verifyToken(token);
        socket.userId = decoded.userId;

        next();
      } catch (error) {
        logger.error("Socket authentication error:", error);
        next(new Error("Authentication error: Invalid token"));
      }
    });

    this.io.on("connection", async (socket) => {
      const userId = socket.userId;
      // Generate correlation ID for this socket connection for distributed tracing
      const correlationId = generateCorrelationId();
      socket.correlationId = correlationId;

      const log = logger.withCorrelationId(correlationId);
      log.info(`User connected: ${userId}`, { socketId: socket.id });

      await this.redisService.addUserOnline(userId, socket.id);

      // Join user to their own room for targeted messaging
      socket.join(userId.toString());

      /** @type {UserOnlinePayload} */
      const userOnlinePayload = { userId };
      socket.broadcast.emit("user_online", userOnlinePayload);

      // Register all event handlers
      roomHandler(this.io, socket, userId);
      messageHandler(this.io, socket, userId);
      typingHandler(this.io, socket, userId);
      presenceHandler(this.io, socket, userId);
    });

    logger.info("Socket.IO server initialized with Redis Adapter");
  }

  getIO() {
    if (!this.io) {
      throw new Error(
        "Socket.IO server not initialized. Call initialize() first."
      );
    }
    return this.io;
  }

  /**
   * Gracefully closes the Socket.IO server and its dedicated Redis connections.
   * Essential for clean shutdowns and preventing open handles in tests.
   */
  async close() {
    if (this.io) {
      this.io.close();
    }
    if (this.pubClient) {
      await this.pubClient.quit();
    }
    if (this.subClient) {
      await this.subClient.quit();
    }
  }
}

module.exports = SocketService;
