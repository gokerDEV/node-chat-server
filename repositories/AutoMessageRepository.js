const AutoMessage = require('../models/AutoMessage');

class AutoMessageRepository {
  async bulkCreateMessages(messages) {
    try {
      return await AutoMessage.insertMany(messages, { ordered: false });
    } catch (error) {
      throw error;
    }
  }

  async findPendingMessages(currentDate) {
    try {
      return await AutoMessage.find({
        sendDate: { $lte: currentDate },
        isQueued: false,
      }).populate('sender receiver', 'username email');
    } catch (error) {
      throw error;
    }
  }

  async markMessagesAsQueued(ids) {
    try {
      return await AutoMessage.updateMany(
        { _id: { $in: ids } },
        { $set: { isQueued: true } }
      );
    } catch (error) {
      throw error;
    }
  }

  async markMessageAsSent(id) {
    try {
      return await AutoMessage.findByIdAndUpdate(id, { $set: { isSent: true } }, { new: true });
    } catch (error) {
      throw error;
    }
  }

  async isMessageAlreadySent(id) {
    try {
      const autoMessage = await AutoMessage.findById(id).select('isSent').lean();
      return autoMessage ? autoMessage.isSent === true : false;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = AutoMessageRepository;

