const mongoose = require("mongoose");
const MessageRepository = require("../repositories/MessageRepository");
const ConversationRepository = require("../repositories/ConversationRepository");
const OutboxRepository = require("../repositories/OutboxRepository");
const { QUEUE_NAMES } = require("../utils/constants");

class MessageService {
  constructor() {
    this.messageRepository = new MessageRepository();
    this.conversationRepository = new ConversationRepository();
    this.outboxRepository = new OutboxRepository();
  }

  /**
   * Helper method to create message and prepare indexing event.
   * Common logic for both transactional and non-transactional paths.
   * @param {Object} params - Message creation parameters
   * @param {string} params.conversationId - Conversation ID
   * @param {string} params.senderId - Sender ID
   * @param {string} params.content - Message content
   * @param {string} params.correlationId - Optional correlation ID
   * @param {Object} session - Optional Mongoose session for transactions
   * @returns {Promise<Object>} - Object with message and outboxEvent
   */
  async _createMessageAndIndex(
    { conversationId, senderId, content, correlationId },
    session = null
  ) {
    const sessionOptions = session ? { session } : {};

    // 1. Create Message
    const message = await this.messageRepository.createMessage(
      {
        conversationId,
        senderId,
        content,
      },
      sessionOptions
    );

    // 2. Update Conversation
    await this.conversationRepository.updateLastMessageAt(
      conversationId,
      sessionOptions
    );

    // 3. Fetch conversation to get participantIds for indexing
    const conversation = await this.conversationRepository.findConversationById(
      conversationId,
      sessionOptions
    );
    const participantIds = conversation
      ? conversation.participants.map((p) => p.toString())
      : [];

    const messageId = message.id;

    if (!messageId) {
      throw new Error("Message ID is missing after creation");
    }

    const outboxOptions = {
      persistent: true,
      messageId,
    };

    if (correlationId) {
      outboxOptions.headers = {
        "x-correlation-id": correlationId,
      };
    }

    // 4. Save indexing intent to Outbox
    const savedOutboxEvent = await this.outboxRepository.createOutboxEvent(
      {
        eventType: "message.created",
        queueName: QUEUE_NAMES.MESSAGE_INDEXING,
        payload: {
          message: {
            id: messageId,
            conversationId: conversationId.toString(),
            senderId: senderId.toString(),
            content: message.content,
            createdAt: message.createdAt || new Date(),
          },
          participantIds,
        },
        options: outboxOptions,
      },
      sessionOptions
    );

    return { message, savedOutboxEvent };
  }

  async createMessage({ conversationId, senderId, content, correlationId }) {
    // Always use transactions for atomicity (standard for production MongoDB Replica Sets)
    const session = await mongoose.startSession();
    try {
      let resultMessage;
      let savedOutboxEvent;

      await session.withTransaction(async () => {
        const result = await this._createMessageAndIndex(
          { conversationId, senderId, content, correlationId },
          session
        );
        resultMessage = result.message;
        savedOutboxEvent = result.savedOutboxEvent;
      });

      if (savedOutboxEvent) {
        this.outboxRepository.emit("outbox:created", savedOutboxEvent);
      }

      return await this.messageRepository.findMessageById(resultMessage.id);
    } finally {
      await session.endSession();
    }
  }

  async getMessagesByConversationId(conversationId, options) {
    return await this.messageRepository.getMessagesByConversationId(
      conversationId,
      options
    );
  }

  async markMessagesAsRead(conversationId, userId) {
    return await this.messageRepository.markMessagesAsRead(
      conversationId,
      userId
    );
  }

  async getUnreadCountsForConversations(conversationIds, userId) {
    return await this.messageRepository.getUnreadCountsForConversations(
      conversationIds,
      userId
    );
  }

  async getMessageContext(conversationId, messageId, limit) {
    return await this.messageRepository.getMessageContext(
      conversationId,
      messageId,
      limit
    );
  }
}

module.exports = MessageService;
