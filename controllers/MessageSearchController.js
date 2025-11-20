const SearchService = require("../services/SearchService");
const asyncHandler = require("../utils/asyncHandler");
const UserService = require("../services/UserService");

class MessageSearchController {
  constructor() {
    this.searchService = new SearchService();
    this.userService = new UserService();
  }

  searchMessages = asyncHandler(async (req, res) => {
    const { q: query, cursor, limit } = req.query;

    if (!query || query.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: "Search query is required" },
      });
    }

    const result = await this.searchService.searchGlobalMessages(
      req.user.userId,
      query,
      {
        cursor,
        limit: limit ? parseInt(limit, 10) : undefined,
      }
    );

    // Extract unique senderIds from search results
    const senderIds = [...new Set(result.messages.map((msg) => msg.senderId))];
    const users = await this.userService.getUsersByIds(senderIds);

    res.status(200).json({
      success: true,
      data: {
        messages: result.messages,
        users,
        pagination: result.pagination,
      },
    });
  });
}

module.exports = MessageSearchController;
