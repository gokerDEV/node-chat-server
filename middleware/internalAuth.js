const logger = require("../config/logger");

const internalAuth = (req, res, next) => {
  const authHeader = req.headers["x-internal-api-key"];
  const internalKey = process.env.INTERNAL_API_KEY;

  if (!internalKey) {
    logger.error("INTERNAL_API_KEY is not set in environment variables!");
    return res
      .status(500)
      .json({ success: false, error: "Server configuration error" });
  }

  if (!authHeader || authHeader !== internalKey) {
    logger.warn(
      `Unauthorized attempt to access internal API from IP: ${req.ip}`
    );
    return res.status(403).json({ success: false, error: "Forbidden" });
  }

  next();
};

module.exports = internalAuth;
