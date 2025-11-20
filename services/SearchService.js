const SearchRepository = require("../repositories/SearchRepository");
const logger = require("../config/logger");

class SearchService {
  constructor() {
    this.searchRepository = new SearchRepository();
  }

  async searchConversationMessages(conversationId, query, options) {
    return await this.searchRepository.searchMessagesByConversation(
      conversationId,
      query,
      options
    );
  }

  async searchGlobalMessages(userId, query, options) {
    return await this.searchRepository.searchMessagesForUser(
      userId,
      query,
      options
    );
  }
}

module.exports = SearchService;
