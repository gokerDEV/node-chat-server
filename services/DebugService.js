const RedisService = require('./RedisService');

class DebugService {
  constructor() {
    this.redisService = new RedisService();
  }

  async getOnlineUserList(cursor = '0', count = 100) {
    try {
      return await this.redisService.getOnlineUserList(cursor, count);
    } catch (error) {
      throw error;
    }
  }

  async getOnlineUserCount() {
    try {
      return await this.redisService.getOnlineUserCount();
    } catch (error) {
      throw error;
    }
  }

  async checkUserOnline(userId) {
    try {
      return await this.redisService.checkUserOnline(userId);
    } catch (error) {
      throw error;
    }
  }
}

module.exports = DebugService;

