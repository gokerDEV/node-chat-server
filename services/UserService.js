const UserRepository = require('../repositories/UserRepository');

class UserService {
  constructor() {
    this.userRepository = new UserRepository();
  }

  async listUsers(options) {
    return await this.userRepository.getAllUsers(options);
  }

  async getUsersByIds(userIds) {
    return await this.userRepository.findUsersByIds(userIds);
  }

  async getMessageSettings(userId) {
    return await this.userRepository.getMessageSettings(userId);
  }

  async updateMessageSettings(userId, messageSettings) {
    return await this.userRepository.updateMessageSettings(userId, messageSettings);
  }
}

module.exports = UserService;

