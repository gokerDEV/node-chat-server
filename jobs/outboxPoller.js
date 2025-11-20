const cron = require("node-cron");
const OutboxService = require("../services/OutboxService");
const OutboxRepository = require("../repositories/OutboxRepository");
const logger = require("../config/logger");
const { generateCorrelationId } = require("../config/logger");
const { OUTBOX_CONFIG } = require("../utils/constants");

const outboxService = new OutboxService();
const outboxRepository = new OutboxRepository();

const startOutboxPoller = () => {
  let processingTimeout = null;

  // Event-driven immediate processing with debouncing
  const processImmediately = async () => {
    if (processingTimeout) {
      return; // Already scheduled, debounce
    }
    processingTimeout = setTimeout(async () => {
      try {
        const result = await outboxService.processPendingEvents(
          OUTBOX_CONFIG.BATCH_SIZE
        );
        if (result.processed > 0 || result.failed > 0) {
          logger.debug(
            `Outbox poller (event-driven): processed ${result.processed}, failed ${result.failed}`
          );
        }
      } catch (error) {
        logger.error("Outbox poller (event-driven) error:", error);
      } finally {
        processingTimeout = null;
      }
    }, OUTBOX_CONFIG.DEBOUNCE_MS);
  };

  // Listen for outbox creation events
  outboxRepository.on("outbox:created", processImmediately);

  // Poll every 5 seconds for pending outbox events (fallback safety net)
  const task = cron.schedule("*/5 * * * * *", async () => {
    // Generate correlation ID for cron-initiated processing
    const correlationId = generateCorrelationId();
    const log = logger.withCorrelationId(correlationId);

    try {
      const result = await outboxService.processPendingEvents(
        OUTBOX_CONFIG.BATCH_SIZE,
        correlationId
      );
      if (result.processed > 0 || result.failed > 0) {
        log.debug(
          `Outbox poller (cron): processed ${result.processed}, failed ${result.failed}`
        );
      }
    } catch (error) {
      log.error("Outbox poller (cron) error:", error);
    }
  });

  // Rescue job: reset stuck events every 5 minutes
  const rescueTask = cron.schedule("*/5 * * * *", async () => {
    try {
      await outboxService.resetStuckEvents(
        OUTBOX_CONFIG.STUCK_THRESHOLD_MINUTES
      );
    } catch (error) {
      logger.error("Outbox rescue job error:", error);
    }
  });

  logger.info(
    "Outbox poller scheduled: Event-driven with 5-second cron fallback"
  );
  return task;
};

// Cleanup job: runs daily at 3 AM
const startOutboxCleanup = () => {
  const task = cron.schedule("0 3 * * *", async () => {
    try {
      await outboxService.cleanupCompletedEvents(7);
    } catch (error) {
      logger.error("Outbox cleanup error:", error);
    }
  });

  logger.info("Outbox cleanup scheduled: Daily at 3:00 AM");
  return task;
};

module.exports = { startOutboxPoller, startOutboxCleanup };
