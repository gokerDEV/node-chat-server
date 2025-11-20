const ConversationService = require('../../services/ConversationService');
const logger = require('../../config/logger');
const { joinRoomSchema } = require('../../validators/socket');
const { createSimpleRateLimiter } = require('../../middleware/rateLimiter');

/**
 * @typedef {import('../../types/asyncapi-types/JoinRoomPayload').JoinRoomPayload} JoinRoomPayload
 * @typedef {import('../../types/asyncapi-types/ErrorPayload').ErrorPayload} ErrorPayload
 */

const conversationService = new ConversationService();

// Rate limiter for join_room: 20 events per 10 seconds
const joinRoomRateLimiter = createSimpleRateLimiter({
  windowMs: 10000,
  max: 20,
  prefix: 'rl:socket:room',
  eventName: 'join_room',
});

/**
 * Register room-related socket event handlers
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {import('socket.io').Socket} socket - Socket instance
 * @param {string} userId - Authenticated user ID
 */
module.exports = (io, socket, userId) => {
  const joinRoomHandler = async (payload) => {
      try {
        // Runtime validation with Joi
        const { error, value } = joinRoomSchema.validate(payload);
        if (error) {
          /** @type {ErrorPayload} */
          const errorPayload = { message: error.details[0].message };
          socket.emit('error', errorPayload);
          return;
        }

        const { conversationId } = value;
        
        try {
          await conversationService.validateParticipation(conversationId, userId);
        } catch (error) {
          /** @type {ErrorPayload} */
          const errorPayload = { message: error.message };
          socket.emit('error', errorPayload);
          return;
        }

        socket.join(conversationId);
        logger.info(`User ${userId} joined room ${conversationId}`);
      } catch (error) {
        logger.error('Error joining room:', error);
        /** @type {ErrorPayload} */
        const errorPayload = { message: 'Failed to join room' };
        socket.emit('error', errorPayload);
      }
    };

  // Apply rate limiter to join_room handler
  const rateLimitedHandler = joinRoomRateLimiter(socket, joinRoomHandler);
  socket.on('join_room', rateLimitedHandler);
};

