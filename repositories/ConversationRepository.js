const Conversation = require("../models/Conversation");
const { Types } = require("mongoose");

class ConversationRepository {
  getUniqueHash(participantIds) {
    return participantIds
      .map((id) => id.toString())
      .sort()
      .join("_");
  }

  async createConversation(participantIds) {
    const sortedParticipants = participantIds.sort().map((id) => id.toString());
    const uniqueHash = this.getUniqueHash(participantIds);

    const existingConversation = await this.findConversationByParticipants(
      participantIds
    );
    if (existingConversation) {
      return await this.findConversationById(existingConversation.id);
    }

    const conversation = new Conversation({
      participants: sortedParticipants,
      uniqueHash,
    });

    try {
      const savedConversation = await conversation.save();
      return await this.findConversationById(savedConversation._id.toString());
    } catch (saveError) {
      // Handle duplicate key error (E11000) - race condition occurred
      if (saveError.code === 11000) {
        // Another request created the conversation, fetch and return it
        const existingConversation = await Conversation.findOne({
          uniqueHash,
        });
        if (existingConversation) {
          return await this.findConversationById(existingConversation.id);
        }
      }
      throw saveError;
    }
  }

  async findConversationByParticipants(participantIds) {
    const sortedParticipants = participantIds.sort().map((id) => id.toString());

    return await Conversation.findOne({
      participants: {
        $all: sortedParticipants,
        $size: sortedParticipants.length,
      },
    });
  }

  async getConversationsForUser(userId, { limit = 20, offset = 0 } = {}) {
    try {
      const userIdObjectId = new Types.ObjectId(userId);

      const pipeline = [
        {
          $match: {
            participants: userIdObjectId,
          },
        },
        {
          $lookup: {
            from: "messages",
            let: { conversationId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$conversationId", "$$conversationId"] },
                      { $ne: ["$senderId", userIdObjectId] },
                      { $eq: ["$isRead", false] },
                    ],
                  },
                },
              },
            ],
            as: "unreadMessages",
          },
        },
        {
          $addFields: {
            unreadCount: { $size: "$unreadMessages" },
          },
        },
        {
          $project: {
            unreadMessages: 0,
          },
        },
        {
          $sort: { lastMessageAt: -1 },
        },
        {
          $skip: offset,
        },
        {
          $limit: limit,
        },
        {
          $project: {
            id: { $toString: "$_id" },
            participants: {
              $map: {
                input: "$participants",
                as: "participant",
                in: { $toString: "$$participant" },
              },
            },
            lastMessageAt: 1,
            createdAt: 1,
            updatedAt: 1,
            unreadCount: 1,
            _id: 0,
          },
        },
      ];

      const conversations = await Conversation.aggregate(pipeline);
      return conversations;
    } catch (error) {
      throw error;
    }
  }

  async updateLastMessageAt(conversationId, options = {}) {
    try {
      const updateOptions = { new: true };
      if (options.session) {
        updateOptions.session = options.session;
      }
      return await Conversation.findByIdAndUpdate(
        conversationId,
        { lastMessageAt: new Date() },
        updateOptions
      );
    } catch (error) {
      throw error;
    }
  }

  async findConversationById(conversationId, options = {}) {
    try {
      let query = Conversation.findById(conversationId);

      if (options.session) {
        query = query.session(options.session);
      }

      const conversation = await query.lean({ virtuals: true });

      if (!conversation) {
        return null;
      }
      conversation.participants = conversation.participants.map((p) =>
        p.toString()
      );
      delete conversation._id;

      return conversation;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = ConversationRepository;
