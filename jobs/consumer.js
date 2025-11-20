const AutomatedMessagingService = require("../services/AutomatedMessagingService");
const QueueService = require("../services/QueueService");
const SearchRepository = require("../repositories/SearchRepository");
const ConversationRepository = require("../repositories/ConversationRepository");
const logger = require("../config/logger");
const { QUEUE_NAMES } = require("../utils/constants");

const startMessageIndexingConsumer = async (queueService, searchRepository) => {
  try {
    await queueService.consumeQueue(
      QUEUE_NAMES.MESSAGE_INDEXING,
      async (data, { messageId, retryCount, correlationId }) => {
        try {
          // Use correlation ID for logging if available
          const log = correlationId
            ? logger.withCorrelationId(correlationId)
            : logger;
          const { message, participantIds } = data;

          // MessageService.createMessage always provides participantIds in payload

          await searchRepository.indexMessage(message, participantIds);
          log.info(`Message indexed successfully: ${messageId}`);
        } catch (error) {
          const log = correlationId
            ? logger.withCorrelationId(correlationId)
            : logger;
          log.error(`Error indexing message ${messageId}:`, error);
          throw error; // Let QueueService handle retry/DLQ
        }
      }
    );
    logger.info("Message indexing consumer started");
  } catch (error) {
    logger.error("Error starting message indexing consumer:", error);
    throw error;
  }
};

const startConsumer = async (
  socketService = null,
  queueService = null,
  searchRepository = null,
  conversationRepository = null
) => {
  try {
    // Create dependencies if not provided (for backward compatibility)
    const queueServiceInstance = queueService || new QueueService();
    const searchRepositoryInstance = searchRepository || new SearchRepository();
    const conversationRepositoryInstance =
      conversationRepository || new ConversationRepository();

    const automatedMessagingService = new AutomatedMessagingService(
      socketService
    );
    await automatedMessagingService.consumer();
    logger.info("Consumer started: Listening to message queue");

    await startMessageIndexingConsumer(
      queueServiceInstance,
      searchRepositoryInstance
    );
  } catch (error) {
    logger.error("Error starting consumer:", error);
    throw error;
  }
};

module.exports = { startConsumer };
