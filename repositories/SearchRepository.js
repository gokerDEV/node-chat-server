const { getElasticsearchClient } = require("../config/elasticsearch");
const logger = require("../config/logger");

class SearchRepository {
  /**
   * Parses cursor and returns search_after array for Elasticsearch pagination.
   * @param {Object} client - Elasticsearch client
   * @param {string} indexName - Elasticsearch index name
   * @param {string} cursor - Cursor string in format "messageId|createdAt" or just "messageId"
   * @returns {Promise<Array|null>} - search_after array [createdAtTimestamp, messageId] or null if invalid
   */
  async _parseCursor(client, indexName, cursor) {
    try {
      // Cursor format: "messageId|createdAt" or just messageId
      // If it's just messageId, we need to fetch the message to get createdAt
      let cursorCreatedAt;
      let id = cursor;

      if (cursor.includes("|")) {
        const parts = cursor.split("|");
        // Validate split result has exactly 2 elements
        if (parts.length !== 2 || !parts[0] || !parts[1]) {
          return null;
        }
        [id, cursorCreatedAt] = parts;
        cursorCreatedAt = new Date(cursorCreatedAt);
        // Validate Date is not Invalid Date
        if (isNaN(cursorCreatedAt.getTime())) {
          return null;
        }
      } else {
        // Validate id is not empty
        if (!id) {
          return null;
        }
        // Fetch the message from Elasticsearch to get createdAt
        const cursorDoc = await client.get({
          index: indexName,
          id,
        });
        if (cursorDoc.found && cursorDoc._source?.createdAt) {
          cursorCreatedAt = new Date(cursorDoc._source.createdAt);
          // Validate Date is not Invalid Date
          if (isNaN(cursorCreatedAt.getTime())) {
            return null;
          }
        } else {
          // Invalid cursor
          return null;
        }
      }

      return [cursorCreatedAt.getTime(), id];
    } catch (cursorError) {
      // Invalid cursor
      return null;
    }
  }

  /**
   * Returns empty search result structure.
   * @returns {Object} - Empty search result with pagination
   */
  _getEmptySearchResult() {
    return {
      messages: [],
      pagination: {
        nextCursor: null,
        hasMore: false,
      },
    };
  }

  /**
   * Unlocks Elasticsearch index if it's read-only.
   * @param {Object} client - Elasticsearch client
   * @param {string} indexName - Index name
   * @returns {Promise<boolean>} - True if unlock was successful, false otherwise
   */
  async _unlockIndexIfReadOnly(client, indexName) {
    try {
      await client.indices.putSettings({
        index: indexName,
        body: {
          index: {
            blocks: {
              read_only_allow_delete: false,
            },
          },
        },
      });
      logger.info("Elasticsearch index unlocked successfully");
      return true;
    } catch (unlockError) {
      logger.error("Failed to unlock Elasticsearch index:", unlockError);
      return false;
    }
  }

  /**
   * Indexes a document in Elasticsearch with retry logic for read-only indices.
   * @param {Object} client - Elasticsearch client
   * @param {string} indexName - Index name
   * @param {Object} document - Document to index
   * @returns {Promise<void>}
   */
  async _indexDocument(client, indexName, document) {
    try {
      await client.index({
        index: indexName,
        id: document.id,
        document: document,
      });
      logger.debug(`Message indexed in Elasticsearch: ${document.id}`);
    } catch (indexError) {
      // If index is read-only (429 or cluster_block_exception), try to unlock it
      const isReadOnly =
        indexError.statusCode === 429 ||
        (indexError.meta?.body?.error?.type === "cluster_block_exception" &&
          indexError.meta?.body?.error?.reason?.includes(
            "read-only-allow-delete"
          ));

      if (isReadOnly) {
        logger.warn(
          "Elasticsearch index is read-only, attempting to unlock..."
        );
        const unlocked = await this._unlockIndexIfReadOnly(client, indexName);
        if (unlocked) {
          // Retry indexing after unlocking
          await client.index({
            index: indexName,
            id: document.id,
            document: document,
          });
          logger.debug(
            `Message indexed in Elasticsearch after unlock: ${document.id}`
          );
        } else {
          throw indexError; // Re-throw original error if unlock failed
        }
      } else {
        throw indexError;
      }
    }
  }

  /**
   * Executes a search query with common pagination and result processing logic.
   * @param {Function} queryBuilder - Function that returns an array of query must clauses
   * @param {string} cursor - Optional cursor for pagination
   * @param {number} limit - Maximum number of results
   * @returns {Promise<Object>} - Search results with messages and pagination
   */
  async _executeSearch(queryBuilder, { cursor, limit = 20 } = {}) {
    const client = getElasticsearchClient();
    const indexName = "messages";
    const actualLimit = Math.min(limit, 100);

    const searchBody = {
      query: {
        bool: {
          must: queryBuilder(),
        },
      },
      sort: [{ createdAt: { order: "desc" } }, { id: { order: "desc" } }],
      size: actualLimit + 1, // Fetch one extra to check if there are more
    };

    // If cursor is provided, use search_after
    if (cursor) {
      const searchAfter = await this._parseCursor(client, indexName, cursor);
      if (searchAfter === null) {
        // Invalid cursor, return empty
        return this._getEmptySearchResult();
      }
      searchBody.search_after = searchAfter;
    }

    const response = await client.search({
      index: indexName,
      body: searchBody,
    });

    const hits = response.hits.hits;
    const hasMore = hits.length > actualLimit;
    const hitsToReturn = hasMore ? hits.slice(0, actualLimit) : hits;

    const messages = hitsToReturn.map((hit) => ({
      id: hit._source.id,
      conversationId: hit._source.conversationId,
      senderId: hit._source.senderId,
      content: hit._source.content,
      createdAt: hit._source.createdAt,
      score: hit._score,
    }));

    // nextCursor is the ID and createdAt of the last message
    const nextCursor =
      messages.length > 0
        ? `${messages[messages.length - 1].id}|${new Date(
            messages[messages.length - 1].createdAt
          ).getTime()}`
        : null;

    return {
      messages,
      pagination: {
        nextCursor,
        hasMore,
      },
    };
  }

  async indexMessage(message, participantIds = []) {
    try {
      const client = getElasticsearchClient();
      const indexName = "messages";

      const document = {
        id: message.id,
        conversationId: message.conversationId.toString(),
        senderId: message.senderId.toString(),
        participantIds,
        content: message.content,
        createdAt: message.createdAt || new Date(),
      };

      await this._indexDocument(client, indexName, document);
    } catch (error) {
      logger.error("Error indexing message in Elasticsearch:", error);
      throw error; // Re-throw to allow Outbox retry mechanism
    }
  }

  async searchMessagesByConversation(
    conversationId,
    query,
    { cursor, limit = 20 } = {}
  ) {
    try {
      return await this._executeSearch(
        () => [
          {
            match: {
              conversationId: conversationId.toString(),
            },
          },
          {
            match: {
              content: {
                query: query,
                operator: "and",
              },
            },
          },
        ],
        { cursor, limit }
      );
    } catch (error) {
      logger.error("Error searching messages in Elasticsearch:", error);
      throw error;
    }
  }

  async searchMessagesForUser(userId, query, { cursor, limit = 20 } = {}) {
    try {
      return await this._executeSearch(
        () => [
          {
            match: {
              content: {
                query: query,
                operator: "and",
              },
            },
          },
          {
            term: {
              participantIds: userId.toString(),
            },
          },
        ],
        { cursor, limit }
      );
    } catch (error) {
      logger.error(
        "Error searching messages for user in Elasticsearch:",
        error
      );
      throw error;
    }
  }
}

module.exports = SearchRepository;
