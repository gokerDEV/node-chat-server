#!/usr/bin/env node

/**
 * Reset Local Services Script
 *
 * This script resets all local development services:
 * - MongoDB: Drops all collections in the database
 * - RabbitMQ: Purges all queues
 * - Redis: Flushes all data
 * - Elasticsearch: Deletes all indices
 *
 * Usage: node scripts/reset-local-services.js [--confirm]
 *
 * WARNING: This will delete ALL data from local services!
 */

require("dotenv").config();
const mongoose = require("mongoose");
const amqp = require("amqplib");
const Redis = require("ioredis");
const { Client } = require("@elastic/elasticsearch");
const { QUEUE_NAMES } = require("../utils/constants");
const logger = require("../config/logger");

// Colors for console output
const colors = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

const log = {
  info: (msg) => console.log(`${colors.cyan}ℹ${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  warn: (msg) => console.log(`${colors.yellow}⚠${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
  section: (msg) =>
    console.log(`\n${colors.blue}━━━ ${msg} ━━━${colors.reset}`),
};

// Check if --confirm flag is provided
const needsConfirmation = !process.argv.includes("--confirm");

if (needsConfirmation) {
  log.warn("This script will DELETE ALL DATA from local services!");
  log.warn("MongoDB: All collections will be dropped");
  log.warn("RabbitMQ: All queues will be purged");
  log.warn("Redis: All keys will be deleted");
  log.warn("Elasticsearch: All indices will be deleted");
  console.log(
    "\nTo proceed, run: node scripts/reset-local-services.js --confirm\n"
  );
  process.exit(0);
}

async function resetMongoDB() {
  log.section("Resetting MongoDB");

  try {
    const mongoUri =
      process.env.MONGODB_URI || "mongodb://localhost:27017/nodelab";
    log.info(`Connecting to MongoDB: ${mongoUri}`);

    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    if (collections.length === 0) {
      log.info("No collections found in database");
    } else {
      log.info(`Found ${collections.length} collection(s)`);

      for (const collection of collections) {
        log.info(`Dropping collection: ${collection.name}`);
        await db.collection(collection.name).drop();
      }

      log.success(`Dropped ${collections.length} collection(s)`);
    }

    await mongoose.connection.close();
    log.success("MongoDB reset completed");
  } catch (error) {
    log.error(`MongoDB reset failed: ${error.message}`);
    throw error;
  }
}

async function resetRabbitMQ() {
  log.section("Resetting RabbitMQ");

  let connection = null;
  let channel = null;

  try {
    const url = process.env.RABBITMQ_URL || "amqp://localhost:5672";
    log.info(`Connecting to RabbitMQ: ${url}`);

    connection = await amqp.connect(url);
    channel = await connection.createChannel();

    // Get all queue names from constants
    const allQueues = [
      QUEUE_NAMES.MESSAGE_SENDING,
      QUEUE_NAMES.MESSAGE_SENDING_WAIT,
      QUEUE_NAMES.MESSAGE_SENDING_DLQ,
      QUEUE_NAMES.MESSAGE_INDEXING,
    ];

    log.info(`Purging ${allQueues.length} queue(s)`);

    for (const queueName of allQueues) {
      try {
        // Check if queue exists
        const queueInfo = await channel.checkQueue(queueName);
        if (queueInfo) {
          // Purge the queue
          const result = await channel.purgeQueue(queueName);
          log.info(
            `Purged queue "${queueName}": ${result.messageCount} message(s) removed`
          );
        }
      } catch (error) {
        if (error.code === 404) {
          log.info(`Queue "${queueName}" does not exist, skipping`);
        } else {
          log.warn(`Error purging queue "${queueName}": ${error.message}`);
        }
      }
    }

    await channel.close();
    await connection.close();
    log.success("RabbitMQ reset completed");
  } catch (error) {
    log.error(`RabbitMQ reset failed: ${error.message}`);
    if (channel) await channel.close().catch(() => {});
    if (connection) await connection.close().catch(() => {});
    throw error;
  }
}

async function resetRedis() {
  log.section("Resetting Redis");

  let redisClient = null;

  try {
    const host = process.env.REDIS_HOST || "localhost";
    const port = process.env.REDIS_PORT || 6379;
    const password = process.env.REDIS_PASSWORD || undefined;

    log.info(`Connecting to Redis: ${host}:${port}`);

    redisClient = new Redis({
      host,
      port: parseInt(port, 10),
      password,
      retryStrategy: () => null, // Disable retry for this script
    });

    // Get key count before flush
    const keyCount = await redisClient.dbsize();
    log.info(`Found ${keyCount} key(s) in Redis`);

    if (keyCount > 0) {
      // Flush all databases
      await redisClient.flushall();
      log.success(`Flushed all ${keyCount} key(s) from Redis`);
    } else {
      log.info("Redis is already empty");
    }

    await redisClient.quit();
    log.success("Redis reset completed");
  } catch (error) {
    log.error(`Redis reset failed: ${error.message}`);
    if (redisClient) await redisClient.quit().catch(() => {});
    throw error;
  }
}

async function resetElasticsearch() {
  log.section("Resetting Elasticsearch");

  let esClient = null;

  try {
    const node = process.env.ELASTICSEARCH_NODE || "http://localhost:9200";
    log.info(`Connecting to Elasticsearch: ${node}`);

    esClient = new Client({
      node,
      maxRetries: 3,
      requestTimeout: 30000,
    });

    // Check if cluster is available
    const health = await esClient.cluster.health();
    log.info(`Elasticsearch cluster status: ${health.status}`);

    // Get all indices (excluding system indices)
    const indices = await esClient.cat.indices({ format: "json" });
    const nonSystemIndices = indices
      .filter((idx) => !idx.index.startsWith("."))
      .map((idx) => idx.index);

    if (nonSystemIndices.length === 0) {
      log.info("No indices found in Elasticsearch");
    } else {
      log.info(`Found ${nonSystemIndices.length} index/indices to delete`);

      for (const indexName of nonSystemIndices) {
        try {
          const exists = await esClient.indices.exists({ index: indexName });
          if (exists) {
            await esClient.indices.delete({ index: indexName });
            log.info(`Deleted index: ${indexName}`);
          } else {
            log.info(`Index "${indexName}" does not exist, skipping`);
          }
        } catch (error) {
          log.warn(`Error deleting index "${indexName}": ${error.message}`);
        }
      }
    }

    log.success("Elasticsearch reset completed");
  } catch (error) {
    log.error(`Elasticsearch reset failed: ${error.message}`);
    throw error;
  }
}

async function main() {
  console.log(`${colors.blue}
╔══════════════════════════════════════════════════════════════╗
║         Local Services Reset Script                           ║
║         This will DELETE ALL DATA from local services        ║
╚══════════════════════════════════════════════════════════════╝
${colors.reset}`);

  const startTime = Date.now();
  const results = {
    mongodb: { success: false, error: null },
    rabbitmq: { success: false, error: null },
    redis: { success: false, error: null },
    elasticsearch: { success: false, error: null },
  };

  // Reset MongoDB
  try {
    await resetMongoDB();
    results.mongodb.success = true;
  } catch (error) {
    results.mongodb.error = error.message;
    log.error(`MongoDB reset failed: ${error.message}`);
  }

  // Reset RabbitMQ
  try {
    await resetRabbitMQ();
    results.rabbitmq.success = true;
  } catch (error) {
    results.rabbitmq.error = error.message;
    log.error(`RabbitMQ reset failed: ${error.message}`);
  }

  // Reset Redis
  try {
    await resetRedis();
    results.redis.success = true;
  } catch (error) {
    results.redis.error = error.message;
    log.error(`Redis reset failed: ${error.message}`);
  }

  // Reset Elasticsearch
  try {
    await resetElasticsearch();
    results.elasticsearch.success = true;
  } catch (error) {
    results.elasticsearch.error = error.message;
    log.error(`Elasticsearch reset failed: ${error.message}`);
  }

  // Summary
  log.section("Reset Summary");
  const services = ["mongodb", "rabbitmq", "redis", "elasticsearch"];
  let allSuccess = true;

  for (const service of services) {
    if (results[service].success) {
      log.success(`${service.toUpperCase()}: Reset successful`);
    } else {
      allSuccess = false;
      log.error(
        `${service.toUpperCase()}: Reset failed - ${results[service].error}`
      );
    }
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\nTotal time: ${duration}s\n`);

  if (allSuccess) {
    log.success("All services reset successfully!");
    process.exit(0);
  } else {
    log.warn("Some services failed to reset. Check the errors above.");
    process.exit(1);
  }
}

// Handle unhandled rejections
process.on("unhandledRejection", (error) => {
  log.error(`Unhandled rejection: ${error.message}`);
  process.exit(1);
});

// Run the script
main().catch((error) => {
  log.error(`Fatal error: ${error.message}`);
  process.exit(1);
});
