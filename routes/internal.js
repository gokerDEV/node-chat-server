const express = require("express");
const router = express.Router();
const JobController = require("../controllers/JobController");
const internalAuth = require("../middleware/internalAuth");

const createInternalRoutes = (socketService = null) => {
  const jobController = new JobController(socketService);

  // Protect all routes in this file with the internal key
  router.use(internalAuth);

  router.post(
    "/jobs/planner",
    jobController.triggerPlanner.bind(jobController)
  );

  return router;
};

module.exports = createInternalRoutes;
