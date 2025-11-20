const logger = require('../../config/logger');
const { typingSchema } = require('../../validators/socket');
const { typingRateLimiter } = require('../../middleware/rateLimiter');

/**
 * @typedef {import('../../types/asyncapi-types/TypingPayload').TypingPayload} TypingPayload
 * @typedef {import('../../types/asyncapi-types/UserTypingPayload').UserTypingPayload} UserTypingPayload
 * @typedef {import('../../types/asyncapi-types/ErrorPayload').ErrorPayload} ErrorPayload
 */

/**
 * Register typing-related socket event handlers
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {import('socket.io').Socket} socket - Socket instance
 * @param {string} userId - Authenticated user ID
 */
module.exports = (io, socket, userId) => {
  const typingHandler = (payload) => {
    try {
      // Runtime validation with Joi
      const { error, value } = typingSchema.validate(payload);
      if (error) {
        /** @type {ErrorPayload} */
        const errorPayload = { message: error.details[0].message };
        socket.emit('error', errorPayload);
        return;
      }

      const { conversationId, isTyping } = value;
      /** @type {UserTypingPayload} */
      const typingPayload = {
        userId,
        conversationId,
        isTyping,
      };
      socket.to(conversationId).emit('user_typing', typingPayload);
    } catch (error) {
      logger.error('Error handling typing event:', error);
      /** @type {ErrorPayload} */
      const errorPayload = { message: 'Failed to handle typing event' };
      socket.emit('error', errorPayload);
    }
  };

  // Apply rate limiter to typing handler
  const rateLimitedHandler = typingRateLimiter(socket, typingHandler);
  
  socket.on('typing', rateLimitedHandler);
};

