const OutboxRepository = require("../repositories/OutboxRepository");
const QueueService = require("./QueueService");
const logger = require("../config/logger");

class OutboxService {
  constructor() {
    this.outboxRepository = new OutboxRepository();
    this.queueService = new QueueService();
  }

  async processPendingEvents(limit = 100, correlationId = null) {
    try {
      // Use correlation ID for logging if provided
      const log = correlationId
        ? logger.withCorrelationId(correlationId)
        : logger;

      let processed = 0;
      let failed = 0;

      // Process one event at a time using atomic locking
      for (let i = 0; i < limit; i++) {
        const event = await this.outboxRepository.findAndLockNextPendingEvent();

        if (!event) {
          // No more pending events
          break;
        }

        try {
          // Extract correlationId from options.headers if present for distributed tracing
          // Use provided correlationId as fallback if event doesn't have one
          const publishOptions = { ...(event.options || {}) };
          if (
            publishOptions.headers &&
            publishOptions.headers["x-correlation-id"]
          ) {
            publishOptions.correlationId =
              publishOptions.headers["x-correlation-id"];
          } else if (correlationId) {
            // Use cron-generated correlationId if event doesn't have one
            if (!publishOptions.headers) {
              publishOptions.headers = {};
            }
            publishOptions.headers["x-correlation-id"] = correlationId;
            publishOptions.correlationId = correlationId;
          }

          // Publish to RabbitMQ
          await this.queueService.publishToQueue(
            event.queueName,
            event.payload,
            publishOptions
          );

          // Mark as completed
          await this.outboxRepository.markAsCompleted(event.id);
          processed++;

          log.debug(`Outbox event processed: ${event.id} (${event.eventType})`);
        } catch (error) {
          // Mark as failed (will be retried by next poll)
          const errorMessage = error.message || String(error);
          await this.outboxRepository.markAsFailed(event.id, errorMessage);
          failed++;

          log.error(`Failed to process outbox event ${event.id}:`, error);
        }
      }

      return { processed, failed };
    } catch (error) {
      const log = correlationId
        ? logger.withCorrelationId(correlationId)
        : logger;
      log.error("Error processing outbox events:", error);
      throw error;
    }
  }

  async resetStuckEvents(timeoutInMinutes) {
    try {
      const timeoutDate = new Date();
      timeoutDate.setMinutes(timeoutDate.getMinutes() - timeoutInMinutes);

      const Outbox = require("../models/Outbox");
      const result = await Outbox.updateMany(
        {
          status: "processing",
          updatedAt: { $lt: timeoutDate },
        },
        {
          $set: { status: "pending" },
          $inc: { retryCount: 1 },
        }
      );

      if (result.modifiedCount > 0) {
        logger.info(
          `Reset ${result.modifiedCount} stuck outbox events to pending status`
        );
      }

      return result.modifiedCount;
    } catch (error) {
      logger.error("Error resetting stuck outbox events:", error);
      throw error;
    }
  }

  async cleanupCompletedEvents(olderThanDays = 7) {
    try {
      const result = await this.outboxRepository.deleteCompletedEvents(
        olderThanDays
      );
      logger.info(
        `Cleaned up ${result.deletedCount} completed outbox events older than ${olderThanDays} days`
      );
      return result.deletedCount;
    } catch (error) {
      logger.error("Error cleaning up outbox events:", error);
      throw error;
    }
  }
}

module.exports = OutboxService;
