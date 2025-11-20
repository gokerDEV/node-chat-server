const RedisService = require('../../services/RedisService');
const logger = require('../../config/logger');

const redisService = new RedisService();

/**
 * @typedef {import('../../types/asyncapi-types/UserOfflinePayload').UserOfflinePayload} UserOfflinePayload
 */

/**
 * Register presence-related socket event handlers
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {import('socket.io').Socket} socket - Socket instance
 * @param {string} userId - Authenticated user ID
 */
module.exports = (io, socket, userId) => {
  socket.on('user_offline', async () => {
    try {
      const wasOnline = await redisService.checkUserOnline(userId);
      if (wasOnline) {
        await redisService.removeUserFromOnline(userId);
        
        const userOfflinePayload = { userId };
        io.emit('user_offline', userOfflinePayload);
        
        logger.info(`User ${userId} went offline by client request`);
      }
    } catch (error) {
      logger.error('Error handling user_offline from client:', error);
    }
  });

  socket.on('disconnect', async () => {
    try {
      const wasOnline = await redisService.checkUserOnline(userId);
      if (wasOnline) {
        await redisService.removeUserOnline(userId, socket.id);
        
        const stillOnline = await redisService.checkUserOnline(userId);
        if (!stillOnline) {
          /** @type {UserOfflinePayload} */
          const userOfflinePayload = { userId };
          io.emit('user_offline', userOfflinePayload);
        }
      }
      
      logger.info(`User disconnected: ${userId}`, { socketId: socket.id });
    } catch (error) {
      logger.error('Error handling disconnect:', error);
    }
  });
};


