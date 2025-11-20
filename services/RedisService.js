const { getRedisClient } = require('../config/redis');
const { REDIS_KEYS } = require('../utils/constants');

class RedisService {
  async addUserOnline(userId, socketId) {
    try {
      const client = getRedisClient();
      const key = `user:online:${userId}`;
      await client.set(key, '1', 'EX', 86400);
    } catch (error) {
      throw error;
    }
  }

  async removeUserOnline(userId, socketId) {
    try {
      const client = getRedisClient();
      const key = `user:online:${userId}`;
      await client.del(key);
    } catch (error) {
      throw error;
    }
  }

  async removeUserFromOnline(userId) {
    try {
      const client = getRedisClient();
      const key = `user:online:${userId}`;
      await client.del(key);
    } catch (error) {
      throw error;
    }
  }

  async checkUserOnline(userId) {
    try {
      const client = getRedisClient();
      const key = `user:online:${userId}`;
      const exists = await client.exists(key);
      return exists === 1;
    } catch (error) {
      throw error;
    }
  }

  async getOnlineUserCount() {
    try {
      const client = getRedisClient();
      // Note: This is an expensive operation as it requires scanning all keys
      // Consider caching the count if this is called frequently
      let count = 0;
      let cursor = '0';
      const pattern = 'user:online:*';
      
      do {
        const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        count += keys.length;
        cursor = nextCursor;
      } while (cursor !== '0');
      
      return count;
    } catch (error) {
      throw error;
    }
  }

  async getOnlineUserList(cursor = '0', count = 100) {
    try {
      const client = getRedisClient();
      // Note: This is an expensive operation as it requires scanning all keys
      // Consider using pagination or caching if this is called frequently
      const results = [];
      let currentCursor = cursor;
      const pattern = 'user:online:*';
      
      do {
        const [nextCursor, keys] = await client.scan(
          currentCursor,
          'MATCH',
          pattern,
          'COUNT',
          count
        );
        
        // Extract userId from key pattern 'user:online:${userId}'
        for (const key of keys) {
          const userId = key.replace('user:online:', '');
          if (userId) {
            results.push(userId);
          }
        }
        
        currentCursor = nextCursor;
      } while (currentCursor !== '0' && results.length < count);
      
      // For backward compatibility, return array of userIds when cursor is '0' (first call)
      if (cursor === '0') {
        return results;
      }
      return { userIds: results, nextCursor: currentCursor };
    } catch (error) {
      throw error;
    }
  }

  async blacklistToken(token, expiryInSeconds) {
    try {
      const client = getRedisClient();
      const key = `${REDIS_KEYS.TOKEN_BLACKLIST_PREFIX}${token}`;
      await client.setex(key, expiryInSeconds, '1');
    } catch (error) {
      throw error;
    }
  }

  async isTokenBlacklisted(token) {
    try {
      const client = getRedisClient();
      const key = `${REDIS_KEYS.TOKEN_BLACKLIST_PREFIX}${token}`;
      const result = await client.get(key);
      return result === '1';
    } catch (error) {
      throw error;
    }
  }

  async cacheConversationData(conversationId, messages, ttl = 3600) {
    try {
      const client = getRedisClient();
      const key = `${REDIS_KEYS.CONVERSATION_CACHE_PREFIX}${conversationId}`;
      await client.setex(key, ttl, JSON.stringify(messages));
    } catch (error) {
      throw error;
    }
  }

  async getCachedConversationData(conversationId) {
    try {
      const client = getRedisClient();
      const key = `${REDIS_KEYS.CONVERSATION_CACHE_PREFIX}${conversationId}`;
      const data = await client.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      throw error;
    }
  }

  async clearConversationCache(conversationId) {
    try {
      const client = getRedisClient();
      const key = `${REDIS_KEYS.CONVERSATION_CACHE_PREFIX}${conversationId}`;
      await client.del(key);
    } catch (error) {
      throw error;
    }
  }

  /**
   * Check if refresh token was recently used (within grace period)
   * Returns true if token was used within the last 10 seconds
   */
  async isRefreshTokenRecentlyUsed(tokenHash) {
    try {
      const client = getRedisClient();
      const key = `refresh:reuse:${tokenHash}`;
      const exists = await client.exists(key);
      return exists === 1;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Mark refresh token as used with grace period
   * Returns true if this is the first use (token should be blacklisted)
   * Returns false if token was already used (within grace period, don't blacklist)
   */
  async markRefreshTokenAsUsed(tokenHash, gracePeriodSeconds = 10) {
    try {
      const client = getRedisClient();
      const key = `refresh:reuse:${tokenHash}`;
      // SET with NX (only if not exists) and EX (expiration)
      // Returns 'OK' if key was set (first use), null if key already exists
      const result = await client.set(key, '1', 'EX', gracePeriodSeconds, 'NX');
      return result === 'OK';
    } catch (error) {
      throw error;
    }
  }
}

module.exports = RedisService;

