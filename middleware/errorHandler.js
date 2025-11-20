const logger = require('../config/logger');
const { generateCorrelationId } = require('../config/logger');
const Sentry = require('@sentry/node');

const errorHandler = (err, req, res, next) => {
  // Use correlation ID if available, otherwise generate one
  const correlationId = req.correlationId || generateCorrelationId();
  const log = logger.withCorrelationId(correlationId);
  
  log.error('Error:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  if (process.env.SENTRY_DSN) {
    Sentry.captureException(err);
  }

  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal Server Error';

  const response = {
    success: false,
    error: {
      message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    },
  };

  // Include correlation ID in error response
  res.setHeader('X-Correlation-ID', correlationId);
  res.status(statusCode).json(response);
};

module.exports = errorHandler;

