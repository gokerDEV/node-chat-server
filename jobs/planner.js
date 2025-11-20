const cron = require("node-cron");
const AutomatedMessagingService = require("../services/AutomatedMessagingService");
const logger = require("../config/logger");

let automatedMessagingService;

const startPlannerJob = (socketService = null) => {
  automatedMessagingService = new AutomatedMessagingService(socketService);
  const task = cron.schedule("0 2 * * *", async () => {
    logger.info("Planner cron job triggered");
    try {
      await automatedMessagingService.planner();
    } catch (error) {
      logger.error("Planner cron job error:", error);
    }
  });

  logger.info("Planner cron job scheduled: Daily at 02:00 AM");
  return task;
};

module.exports = { startPlannerJob };
