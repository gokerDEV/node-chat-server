const ConversationRepository = require("../repositories/ConversationRepository");

class ConversationService {
  constructor() {
    this.conversationRepository = new ConversationRepository();
  }

  async getConversationsForUser(userId, options = {}) {
    return await this.conversationRepository.getConversationsForUser(
      userId,
      options
    );
  }

  async createConversation(participantIds) {
    return await this.conversationRepository.createConversation(participantIds);
  }

  async findConversationById(conversationId) {
    return await this.conversationRepository.findConversationById(
      conversationId
    );
  }

  async validateParticipation(conversationId, userId) {
    const conversation = await this.conversationRepository.findConversationById(
      conversationId
    );
    if (!conversation) {
      const error = new Error("Conversation not found");
      error.statusCode = 404;
      throw error;
    }
    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId
    );
    if (!isParticipant) {
      const error = new Error("Not a participant in this conversation");
      error.statusCode = 403;
      throw error;
    }
    return conversation;
  }
}

module.exports = ConversationService;
