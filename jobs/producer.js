const cron = require("node-cron");
const AutomatedMessagingService = require("../services/AutomatedMessagingService");
const logger = require("../config/logger");

let automatedMessagingService;

const startProducerJob = (socketService = null) => {
  automatedMessagingService = new AutomatedMessagingService(socketService);
  const task = cron.schedule("* * * * *", async () => {
    try {
      await automatedMessagingService.producer();
    } catch (error) {
      logger.error("Producer cron job error:", error);
    }
  });

  logger.info("Producer cron job scheduled: Every minute");
  return task;
};

module.exports = { startProducerJob };
