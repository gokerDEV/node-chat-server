const Joi = require('joi');

const envSchema = Joi.object({
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  MONGODB_URI: Joi.string()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.required(),
      otherwise: Joi.optional().default('mongodb://localhost:27017/nodelab'),
    })
    .pattern(/^mongodb(\+srv)?:\/\//)
    .messages({
      'string.pattern.base': 'MONGODB_URI must be a valid MongoDB connection string',
      'any.required': 'MONGODB_URI is required in production',
    }),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().integer().min(1).max(65535).default(6379),
  REDIS_PASSWORD: Joi.string().optional().allow(''),
  JWT_SECRET: Joi.string()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().min(32).invalid('your-super-secret-jwt-key-change-in-production').required().messages({
        'any.invalid': 'JWT_SECRET cannot be the default example value in production',
      }),
      otherwise: Joi.string().min(16).required(),
    })
    .messages({
      'string.min': 'JWT_SECRET must be at least 32 characters long in production, 16 in development',
      'any.required': 'JWT_SECRET is required',
      'string.empty': 'JWT_SECRET cannot be empty',
    }),
  JWT_ACCESS_EXPIRY: Joi.string()
    .pattern(/^\d+[smhd]$/)
    .default('15m')
    .messages({
      'string.pattern.base': 'JWT_ACCESS_EXPIRY must match pattern like "15m", "1h", "7d"',
    }),
  JWT_REFRESH_EXPIRY: Joi.string()
    .pattern(/^\d+[smhd]$/)
    .default('7d')
    .messages({
      'string.pattern.base': 'JWT_REFRESH_EXPIRY must match pattern like "15m", "1h", "7d"',
    }),
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  RABBITMQ_URL: Joi.string()
    .uri({ scheme: ['amqp', 'amqps'] })
    .default('amqp://localhost:5672')
    .messages({
      'string.uri': 'RABBITMQ_URL must be a valid AMQP URL',
    }),
  ELASTICSEARCH_NODE: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('http://localhost:9200')
    .messages({
      'string.uri': 'ELASTICSEARCH_NODE must be a valid HTTP URL',
    }),
  CORS_ORIGIN: Joi.string()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().invalid('*').required().messages({
        'any.invalid': 'CORS_ORIGIN cannot be "*" in production for security reasons',
        'any.required': 'CORS_ORIGIN is required in production',
      }),
      otherwise: Joi.string().default('*'),
    }),
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug')
    .default('info'),
  SENTRY_DSN: Joi.string()
    .uri()
    .optional()
    .allow('')
    .messages({
      'string.uri': 'SENTRY_DSN must be a valid URL if provided',
    }),
  SENTRY_ENVIRONMENT: Joi.string().optional().allow(''),
}).unknown();

let validatedEnv = null;

const validateEnv = () => {
  if (validatedEnv) {
    return validatedEnv;
  }

  const { error, value } = envSchema.validate(process.env, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errorMessages = error.details.map((detail) => detail.message).join(', ');
    throw new Error(`Environment validation failed: ${errorMessages}`);
  }

  validatedEnv = value;
  return validatedEnv;
};

const getEnv = () => {
  if (!validatedEnv) {
    validateEnv();
  }
  return validatedEnv;
};

module.exports = {
  validateEnv,
  getEnv,
};

