const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient } = require('../config/redis');
const logger = require('../config/logger');

const createRedisStore = (prefix) => {
  try {
    const redisClient = getRedisClient();
    return new RedisStore({
      sendCommand: (...args) => redisClient.call(...args),
      prefix: prefix,
    });
  } catch (error) {
    logger.warn(`Failed to initialize Redis store for ${prefix}, falling back to memory store:`, error);
    return undefined; // Will use memory store as fallback
  }
};

const authRateLimiter = rateLimit({
  store: createRedisStore('rl:auth'),
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: {
      message: 'Too many authentication attempts, please try again later.',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const generalRateLimiter = rateLimit({
  store: createRedisStore('rl:general'),
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: {
    success: false,
    error: {
      message: 'Too many requests, please try again later.',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Simple socket rate limiter using atomic INCR + EXPIRE via Lua script
 * More efficient than sliding window for high-frequency events like typing
 * @param {Object} options - Rate limit options
 * @param {number} options.windowMs - Time window in milliseconds (default: 5000)
 * @param {number} options.max - Maximum number of events allowed in window (default: 10)
 * @param {string} options.prefix - Redis key prefix (default: 'rl:socket')
 * @param {string} options.eventName - Event name for rate limiting (required)
 * @returns {Function} Wrapped handler function
 */
const createSimpleRateLimiter = ({ windowMs = 5000, max = 10, prefix = 'rl:socket', eventName } = {}) => {
  if (!eventName) {
    throw new Error('eventName is required for socket rate limiter');
  }

  const redisClient = getRedisClient();
  
  // Lua script for atomic INCR + EXPIRE operation
  // This ensures the key always has a TTL, preventing "zombie keys" that persist forever
  const luaScript = `
    local current = redis.call("INCR", KEYS[1])
    if current == 1 then
      redis.call("EXPIRE", KEYS[1], ARGV[1])
    end
    return current
  `;
  
  return (socket, handler) => {
    return async (payload) => {
      const userId = socket.userId;
      if (!userId) {
        // If no userId, allow but log warning
        logger.warn('Socket rate limiter called without userId');
        return handler(payload);
      }

      const key = `${prefix}:${eventName}:${userId}`;

      try {
        // Atomically increment counter and set expiration if first increment
        const count = await redisClient.eval(
          luaScript,
          1, // Number of keys
          key, // KEYS[1]
          Math.ceil(windowMs / 1000) // ARGV[1] - TTL in seconds
        );

        if (count > max) {
          // Rate limit exceeded
          /** @type {import('../types/asyncapi-types/ErrorPayload').ErrorPayload} */
          const errorPayload = { 
            message: `Rate limit exceeded. Maximum ${max} ${eventName} events per ${windowMs / 1000} seconds.` 
          };
          socket.emit('error', errorPayload);
          logger.warn(`Rate limit exceeded for user ${userId} on event ${eventName}`);
          return;
        }

        // Call the original handler
        return handler(payload);
      } catch (error) {
        logger.error('Error in simple socket rate limiter:', error);
        // On error, allow the request to proceed (fail open)
        return handler(payload);
      }
    };
  };
};

/**
 * Socket rate limiter using Redis-based sliding window algorithm
 * More precise but more expensive - use for events that need exact timing
 * @param {Object} options - Rate limit options
 * @param {number} options.windowMs - Time window in milliseconds (default: 5000)
 * @param {number} options.max - Maximum number of events allowed in window (default: 10)
 * @param {string} options.prefix - Redis key prefix (default: 'rl:socket')
 * @param {string} options.eventName - Event name for rate limiting (required)
 * @returns {Function} Wrapped handler function
 */
const createSocketRateLimiter = ({ windowMs = 5000, max = 10, prefix = 'rl:socket', eventName } = {}) => {
  if (!eventName) {
    throw new Error('eventName is required for socket rate limiter');
  }

  const redisClient = getRedisClient();
  
  return (socket, handler) => {
    return async (payload) => {
      const userId = socket.userId;
      if (!userId) {
        // If no userId, allow but log warning
        logger.warn('Socket rate limiter called without userId');
        return handler(payload);
      }

      const key = `${prefix}:${eventName}:${userId}`;
      const now = Date.now();
      const windowStart = now - windowMs;

      try {
        // Get current count and remove expired entries
        const pipeline = redisClient.pipeline();
        pipeline.zremrangebyscore(key, 0, windowStart);
        pipeline.zcard(key);
        const results = await pipeline.exec();

        if (!results || results.length < 2) {
          logger.error('Redis pipeline error in socket rate limiter');
          return handler(payload);
        }

        const currentCount = results[1][1] || 0;

        if (currentCount >= max) {
          // Rate limit exceeded
          /** @type {import('../types/asyncapi-types/ErrorPayload').ErrorPayload} */
          const errorPayload = { 
            message: `Rate limit exceeded. Maximum ${max} ${eventName} events per ${windowMs / 1000} seconds.` 
          };
          socket.emit('error', errorPayload);
          logger.warn(`Rate limit exceeded for user ${userId} on event ${eventName}`);
          return;
        }

        // Add current timestamp to sorted set
        await redisClient.zadd(key, now, `${now}-${Math.random()}`);
        // Set expiration on the key
        await redisClient.expire(key, Math.ceil(windowMs / 1000) + 1);

        // Call the original handler
        return handler(payload);
      } catch (error) {
        logger.error('Error in socket rate limiter:', error);
        // On error, allow the request to proceed (fail open)
        return handler(payload);
      }
    };
  };
};

// Typing event rate limiter: 10 events per 5 seconds
// Uses simple INCR+EXPIRE pattern for better performance with high-frequency events
const typingRateLimiter = createSimpleRateLimiter({
  windowMs: 5000,
  max: 10,
  prefix: 'rl:socket:typing',
  eventName: 'typing',
});

module.exports = {
  authRateLimiter,
  generalRateLimiter,
  createSocketRateLimiter,
  createSimpleRateLimiter,
  typingRateLimiter,
};

