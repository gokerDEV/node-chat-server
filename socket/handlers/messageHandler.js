const MessageService = require("../../services/MessageService");
const ConversationService = require("../../services/ConversationService");
const logger = require("../../config/logger");
const {
  sendMessageSchema,
  readMessageSchema,
} = require("../../validators/socket");
const { createSimpleRateLimiter } = require("../../middleware/rateLimiter");

/**
 * @typedef {import('../../types/asyncapi-types/SendMessagePayload').SendMessagePayload} SendMessagePayload
 * @typedef {import('../../types/asyncapi-types/ReadMessagePayload').ReadMessagePayload} ReadMessagePayload
 * @typedef {import('../../types/asyncapi-types/ErrorPayload').ErrorPayload} ErrorPayload
 * @typedef {import('../../types/asyncapi-types/MessagesReadPayload').MessagesReadPayload} MessagesReadPayload
 * @typedef {import('../../types/asyncapi-types/MessageReceivedPayload').MessageReceivedPayload} MessageReceivedPayload
 */

const conversationService = new ConversationService();
const messageService = new MessageService();

// Rate limiter for send_message: 30 events per 10 seconds
const sendMessageRateLimiter = createSimpleRateLimiter({
  windowMs: 10000,
  max: 30,
  prefix: "rl:socket:message",
  eventName: "send_message",
});

/**
 * Register message-related socket event handlers
 * @param {import('socket.io').Server} io - Socket.IO server instance
 * @param {import('socket.io').Socket} socket - Socket instance
 * @param {string} userId - Authenticated user ID
 */
module.exports = (io, socket, userId) => {
  const sendMessageHandler = async (payload) => {
    try {
      // Runtime validation with Joi
      const { error, value } = sendMessageSchema.validate(payload);
      if (error) {
        /** @type {ErrorPayload} */
        const errorPayload = { message: error.details[0].message };
        socket.emit("error", errorPayload);
        return;
      }

      const { conversationId, content } = value;

      let conversation;
      try {
        conversation = await conversationService.validateParticipation(
          conversationId,
          userId
        );
      } catch (error) {
        /** @type {ErrorPayload} */
        const errorPayload = { message: error.message };
        socket.emit("error", errorPayload);
        return;
      }

      const message = await messageService.createMessage({
        conversationId,
        senderId: userId,
        content,
        correlationId: socket.correlationId,
      });

      // Message is already in standardized format from MessageService
      /** @type {MessageReceivedPayload} */
      const messageReceivedPayload = {
        message,
      };

      // Emit to each participant's room directly (O(1) per participant)
      // Users are automatically joined to their own room by userId in SocketService
      const participantIds = conversation.participants.map((p) => p.toString());

      for (const participantId of participantIds) {
        io.to(participantId.toString()).emit("message_received", messageReceivedPayload);
      }

      logger.info(
        `Message sent in conversation ${conversationId} by user ${userId}`
      );
    } catch (error) {
      logger.error("Error sending message:", error);
      /** @type {ErrorPayload} */
      const errorPayload = { message: "Failed to send message" };
      socket.emit("error", errorPayload);
    }
  };

  // Apply rate limiter to send_message handler
  const rateLimitedSendHandler = sendMessageRateLimiter(
    socket,
    sendMessageHandler
  );
  socket.on("send_message", rateLimitedSendHandler);

  socket.on(
    "read_message",
    /**
     * @param {ReadMessagePayload} payload
     */
    async (payload) => {
      try {
        // Runtime validation with Joi
        const { error, value } = readMessageSchema.validate(payload);
        if (error) {
          /** @type {ErrorPayload} */
          const errorPayload = { message: error.details[0].message };
          socket.emit("error", errorPayload);
          return;
        }

        const { conversationId } = value;
        const updateResult = await messageService.markMessagesAsRead(
          conversationId,
          userId
        );

        // Verify that messages were actually updated (isRead set to true)
        if (updateResult && updateResult.modifiedCount > 0) {
          /** @type {MessagesReadPayload} */
          const messagesReadPayload = {
            userId,
            conversationId,
          };
          // Emit to all participants in the conversation (including the sender)
          io.to(conversationId).emit("messages_read", messagesReadPayload);
          logger.info(
            `Messages marked as read in conversation ${conversationId} by user ${userId}`,
            {
              modifiedCount: updateResult.modifiedCount,
            }
          );
        } else {
          logger.info(
            `No unread messages to mark in conversation ${conversationId} for user ${userId}`
          );
        }
      } catch (error) {
        logger.error("Error marking messages as read:", error);
        /** @type {ErrorPayload} */
        const errorPayload = { message: "Failed to mark messages as read" };
        socket.emit("error", errorPayload);
      }
    }
  );
};
