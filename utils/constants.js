module.exports = {
  QUEUE_NAMES: {
    MESSAGE_SENDING: "message_sending_queue",
    MESSAGE_SENDING_WAIT: "message_sending_wait_queue",
    MESSAGE_SENDING_DLQ: "message_sending_dlq",
    MESSAGE_INDEXING: "message_indexing_queue",
  },
  REDIS_KEYS: {
    ONLINE_USERS_MAP: "online_users_map",
    TOKEN_BLACKLIST_PREFIX: "blacklist:token:",
    CONVERSATION_CACHE_PREFIX: "cache:conversation:",
  },
  MAX_RETRY_ATTEMPTS: 3,
  RETRY_DELAY_BASE_MS: 1000,
  AUTO_MESSAGE_HOURS: {
    START: 9,
    END: 21,
  },
  PAGINATION: {
    DEFAULT_PAGE: 1,
    DEFAULT_PAGE_SIZE: 20,
    MAX_PAGE_SIZE: 100,
  },
  OUTBOX_CONFIG: {
    BATCH_SIZE: 50,
    DEBOUNCE_MS: 100,
    STUCK_THRESHOLD_MINUTES: 10,
  },
};
