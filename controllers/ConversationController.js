const ConversationService = require("../services/ConversationService");
const UserService = require("../services/UserService");
const SearchService = require("../services/SearchService");
const MessageService = require("../services/MessageService");
const { PAGINATION } = require("../utils/constants");
const asyncHandler = require("../utils/asyncHandler");

class ConversationController {
  constructor() {
    this.conversationService = new ConversationService();
    this.userService = new UserService();
    this.searchService = new SearchService();
    this.messageService = new MessageService();
  }

  getConversations = asyncHandler(async (req, res) => {
    const { limit = PAGINATION.DEFAULT_PAGE_SIZE, offset = 0 } = req.query;
    const conversations =
      await this.conversationService.getConversationsForUser(req.user.userId, {
        limit: parseInt(limit, 10),
        offset: parseInt(offset, 10),
      });

    // Collect all unique participant IDs from all conversations
    const allParticipantIds = new Set();
    conversations.forEach((conversation) => {
      conversation.participants.forEach((participantId) => {
        allParticipantIds.add(participantId);
      });
    });

    // Fetch user details for all participants
    const users = await this.userService.getUsersByIds(
      Array.from(allParticipantIds)
    );

    res.status(200).json({
      success: true,
      data: { conversations, users },
    });
  });

  createConversation = asyncHandler(async (req, res) => {
    const { userId } = req.body;
    const currentUserId = req.user.userId;

    if (userId === currentUserId) {
      return res.status(400).json({
        success: false,
        error: { message: "Cannot create conversation with yourself" },
      });
    }

    const participantIds = [currentUserId, userId];
    const conversation = await this.conversationService.createConversation(
      participantIds
    );

    res.status(201).json({
      success: true,
      data: { conversation },
    });
  });

  getMessages = asyncHandler(async (req, res) => {
    const { id: conversationId } = req.params;
    const { cursor, limit } = req.query;

    const conversation = await this.conversationService.findConversationById(
      conversationId
    );
    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: { message: "Conversation not found" },
      });
    }

    const isParticipant = conversation.participants.includes(req.user.userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        error: { message: "Not a participant in this conversation" },
      });
    }

    const result = await this.messageService.getMessagesByConversationId(
      conversationId,
      {
        cursor,
        limit: limit ? parseInt(limit, 10) : undefined,
      }
    );

    // Fetch user data for frontend to display sender names and avatars
    const users = await this.userService.getUsersByIds(
      conversation.participants
    );

    res.status(200).json({
      success: true,
      data: {
        messages: result.messages,
        users,
        pagination: result.pagination,
      },
    });
  });

  searchMessages = asyncHandler(async (req, res) => {
    const { id: conversationId } = req.params;
    const { q: query, cursor, limit } = req.query;

    const conversation = await this.conversationService.findConversationById(
      conversationId
    );
    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: { message: "Conversation not found" },
      });
    }

    const isParticipant = conversation.participants.includes(req.user.userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        error: { message: "Not a participant in this conversation" },
      });
    }

    const result = await this.searchService.searchConversationMessages(
      conversationId,
      query,
      {
        cursor,
        limit: limit ? parseInt(limit, 10) : undefined,
      }
    );

    // Fetch user data for frontend to display sender names and avatars
    const users = await this.userService.getUsersByIds(
      conversation.participants
    );

    res.status(200).json({
      success: true,
      data: {
        messages: result.messages,
        users,
        pagination: result.pagination,
      },
    });
  });

  getMessageContext = asyncHandler(async (req, res) => {
    const { id: conversationId } = req.params;
    const { messageId, limit } = req.query;

    if (!messageId) {
      return res.status(400).json({
        success: false,
        error: { message: "Message ID is required" },
      });
    }

    const conversation = await this.conversationService.findConversationById(
      conversationId
    );
    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: { message: "Conversation not found" },
      });
    }

    const isParticipant = conversation.participants.includes(req.user.userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        error: { message: "Not a participant in this conversation" },
      });
    }

    const result = await this.messageService.getMessageContext(
      conversationId,
      messageId,
      limit ? parseInt(limit, 10) : undefined
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        error: { message: "Message not found" },
      });
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  });
}

module.exports = ConversationController;
