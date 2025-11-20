const Message = require("../models/Message");
const { PAGINATION } = require("../utils/constants");

class MessageRepository {
  async createMessage({ conversationId, senderId, content }, options = {}) {
    const message = new Message({
      conversationId,
      senderId,
      content,
    });

    if (options.session) {
      return await message.save({ session: options.session });
    }
    return await message.save();
  }

  async getMessagesByConversationId(
    conversationId,
    { cursor, limit = PAGINATION.DEFAULT_PAGE_SIZE } = {}
  ) {
    const mongoose = require("mongoose");
    const actualLimit = Math.min(limit, PAGINATION.MAX_PAGE_SIZE);

    let query = { conversationId };

    // If cursor is provided, find messages before the cursor message
    if (cursor) {
      const cursorMessage = await Message.findById(cursor).lean();
      if (
        cursorMessage &&
        cursorMessage.conversationId.toString() === conversationId.toString()
      ) {
        // Get messages created before the cursor message, or same createdAt but different _id
        query.$or = [
          { createdAt: { $lt: cursorMessage.createdAt } },
          {
            createdAt: cursorMessage.createdAt,
            _id: { $lt: new mongoose.Types.ObjectId(cursor) },
          },
        ];
      } else {
        // Invalid cursor, return empty
        return {
          messages: [],
          pagination: {
            nextCursor: null,
            hasMore: false,
          },
        };
      }
    }

    // Fetch messages (newest first, then reverse to get chronological order)
    const messages = await Message.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(actualLimit + 1) // Fetch one extra to check if there are more
      .lean({ virtuals: true });

    const hasMore = messages.length > actualLimit;
    const messagesToReturn = hasMore
      ? messages.slice(0, actualLimit)
      : messages;

    const transformedMessages = messagesToReturn.reverse();

    // nextCursor is the ID of the oldest message in the current page
    const nextCursor =
      transformedMessages.length > 0 ? transformedMessages[0].id : null;

    return {
      messages: transformedMessages,
      pagination: {
        nextCursor,
        hasMore,
      },
    };
  }

  async markMessagesAsRead(conversationId, userId) {
    return await Message.updateMany(
      {
        conversationId,
        senderId: { $ne: userId },
        isRead: false,
      },
      {
        $set: { isRead: true },
      }
    );
  }

  async findMessageById(messageId) {
    const message = await Message.findById(messageId).lean({
      virtuals: true,
    });
    return message;
  }

  async countUnreadMessages(conversationId, userId) {
    return await Message.countDocuments({
      conversationId,
      senderId: { $ne: userId },
      isRead: false,
    });
  }

  async getUnreadCountsForConversations(conversationIds, userId) {
    const counts = await Message.aggregate([
      {
        $match: {
          conversationId: { $in: conversationIds },
          senderId: { $ne: userId },
          isRead: false,
        },
      },
      {
        $group: {
          _id: "$conversationId",
          count: { $sum: 1 },
        },
      },
    ]);

    const countMap = {};
    counts.forEach((item) => {
      countMap[item._id.toString()] = item.count;
    });

    return countMap;
  }

  async getMessageContext(conversationId, messageId, limit = 20) {
    const mongoose = require("mongoose");
    const actualLimit = Math.min(limit, 100);
    const messageObjectId = new mongoose.Types.ObjectId(messageId);

    // Find target message
    const targetMessage = await Message.findOne({
      _id: messageObjectId,
      conversationId,
    }).lean({ virtuals: true });

    if (!targetMessage) {
      return null;
    }

    const targetCreatedAt = targetMessage.createdAt;

    // Fetch messages before target (older messages)
    const messagesBefore = await Message.find({
      conversationId,
      $or: [
        { createdAt: { $lt: targetCreatedAt } },
        {
          createdAt: targetCreatedAt,
          _id: { $lt: messageObjectId },
        },
      ],
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(actualLimit + 1)
      .lean({ virtuals: true });

    const hasMoreBefore = messagesBefore.length > actualLimit;
    const messagesBeforeToReturn = hasMoreBefore
      ? messagesBefore.slice(0, actualLimit)
      : messagesBefore;

    // Fetch messages after target (newer messages)
    const messagesAfter = await Message.find({
      conversationId,
      $or: [
        { createdAt: { $gt: targetCreatedAt } },
        {
          createdAt: targetCreatedAt,
          _id: { $gt: messageObjectId },
        },
      ],
    })
      .sort({ createdAt: 1, _id: 1 })
      .limit(actualLimit + 1)
      .lean({ virtuals: true });

    const hasMoreAfter = messagesAfter.length > actualLimit;
    const messagesAfterToReturn = hasMoreAfter
      ? messagesAfter.slice(0, actualLimit)
      : messagesAfter;

    const transformedBefore = messagesBeforeToReturn.reverse();
    const transformedAfter = messagesAfterToReturn;

    // Calculate nextCursor for before messages (oldest message ID in the before list)
    const nextCursorBefore =
      transformedBefore.length > 0 && hasMoreBefore
        ? transformedBefore[0].id
        : null;

    // Calculate nextCursor for after messages (newest message ID in the after list)
    const nextCursorAfter =
      transformedAfter.length > 0 && hasMoreAfter
        ? transformedAfter[transformedAfter.length - 1].id
        : null;

    // Overall pagination: hasMore is true if there are more messages in either direction
    const hasMore = hasMoreBefore || hasMoreAfter;
    // nextCursor points to the oldest message (for loading more older messages)
    const nextCursor = nextCursorBefore;

    return {
      targetMessage: targetMessage,
      messagesBefore: transformedBefore,
      messagesAfter: transformedAfter,
      hasMoreBefore,
      hasMoreAfter,
      pagination: {
        nextCursor,
        hasMore,
      },
    };
  }
}

module.exports = MessageRepository;
