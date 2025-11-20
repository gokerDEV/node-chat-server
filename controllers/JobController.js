const AutomatedMessagingService = require("../services/AutomatedMessagingService");
const asyncHandler = require("../utils/asyncHandler");

class JobController {
  constructor(socketService = null) {
    this.automatedMessagingService = new AutomatedMessagingService(
      socketService
    );
  }

  triggerPlanner = asyncHandler(async (req, res) => {
    // This runs the logic immediately when the endpoint is hit
    const result = await this.automatedMessagingService.planner();

    res.status(200).json({
      success: true,
      data: result,
    });
  });
}

module.exports = JobController;
