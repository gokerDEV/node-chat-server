const winston = require('winston');
const crypto = require('crypto');

const isProduction = process.env.NODE_ENV === 'production';

// JSON format for file transports (used in both environments)
const jsonFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// Colorized human-readable format for console in development
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.simple()
);

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: jsonFormat,
  defaultMeta: { service: 'nodelab' },
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error', format: jsonFormat }),
    new winston.transports.File({ filename: 'combined.log', format: jsonFormat }),
  ],
});

// Add console transport with appropriate format based on environment
if (!isProduction) {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
} else {
  // In production, also log to console with JSON format (for containerized environments)
  logger.add(
    new winston.transports.Console({
      format: jsonFormat,
    })
  );
}

/**
 * Generate a correlation ID (UUID v4)
 * @returns {string} Correlation ID
 */
const generateCorrelationId = () => {
  return crypto.randomUUID();
};

/**
 * Create a child logger with correlation ID
 * @param {string} correlationId - Correlation ID to include in logs
 * @returns {winston.Logger} Child logger instance
 */
logger.withCorrelationId = (correlationId) => {
  return logger.child({ correlationId });
};

module.exports = logger;
module.exports.generateCorrelationId = generateCorrelationId;

