const { generateCorrelationId } = require('../config/logger');

/**
 * Middleware to generate or extract correlation ID from request
 * Checks for X-Correlation-ID header, or generates a new one if missing
 * Attaches correlationId to req object for use throughout the request lifecycle
 */
const correlationIdMiddleware = (req, res, next) => {
  // Check for existing correlation ID in header, or generate new one
  const correlationId = req.headers['x-correlation-id'] || generateCorrelationId();
  
  // Attach to request object
  req.correlationId = correlationId;
  
  // Add to response headers for client tracking
  res.setHeader('X-Correlation-ID', correlationId);
  
  next();
};

module.exports = correlationIdMiddleware;


