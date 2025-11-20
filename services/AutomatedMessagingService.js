const AutoMessageRepository = require("../repositories/AutoMessageRepository");
const UserRepository = require("../repositories/UserRepository");
const QueueService = require("./QueueService");
const MessageService = require("./MessageService");
const ConversationRepository = require("../repositories/ConversationRepository");
const RedisService = require("./RedisService");
const logger = require("../config/logger");
const { QUEUE_NAMES, AUTO_MESSAGE_HOURS } = require("../utils/constants");
const { getAutomatedMessages } = require("../config/automatedMessages");

/**
 * @typedef {import('../types/asyncapi-types/MessageReceivedPayload').MessageReceivedPayload} MessageReceivedPayload
 */

class AutomatedMessagingService {
  constructor(socketService = null) {
    this._automatedMessages = null;
    this.autoMessageRepository = new AutoMessageRepository();
    this.userRepository = new UserRepository();
    this.queueService = new QueueService();
    this.messageService = new MessageService();
    this.conversationRepository = new ConversationRepository();
    this.redisService = new RedisService();
    this.socketService = socketService;
  }

  async _getAutomatedMessages() {
    if (this._automatedMessages === null) {
      this._automatedMessages = await getAutomatedMessages();
    }
    return this._automatedMessages;
  }

  shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  generateRandomSendDate() {
    const today = new Date();
    const startHour = AUTO_MESSAGE_HOURS.START;
    const endHour = AUTO_MESSAGE_HOURS.END;

    const randomHour =
      Math.floor(Math.random() * (endHour - startHour + 1)) + startHour;
    const randomMinute = Math.floor(Math.random() * 60);
    const randomSecond = Math.floor(Math.random() * 60);

    const sendDate = new Date(today);
    sendDate.setHours(randomHour, randomMinute, randomSecond, 0);

    return sendDate;
  }

  /**
   * Core Planner Job (Global Shuffle Version)
   * Fetches all IDs, shuffles them globally, and creates pairs.
   */
  async planner() {
    logger.info("Starting planner job: Global Random Pair Matching");

    // 1. Fetch ALL active user IDs.
    const activeUsers = await this.userRepository.getActiveUserIds();

    const totalUsers = activeUsers.length;
    if (totalUsers < 2) {
      logger.warn("Not enough active users for pairing");
      return { success: false, message: "Not enough users" };
    }

    // 2. Perform Global Shuffle
    const shuffledUsers = this.shuffleArray(activeUsers);
    logger.info(`Fetched and globally shuffled ${totalUsers} users.`);

    // Load messages cache
    await this._getAutomatedMessages();

    const BATCH_SIZE = 1000; // Write to DB in chunks of 1000
    let currentBatchPairs = [];
    let totalPairsCreated = 0;

    // 3. Create Pairs
    for (let i = 0; i < shuffledUsers.length - 1; i += 2) {
      const sender = shuffledUsers[i];
      const receiver = shuffledUsers[i + 1];

      currentBatchPairs.push({ sender, receiver });

      // Flush batch if full
      if (currentBatchPairs.length >= BATCH_SIZE) {
        await this.createAutoMessagesBatch(currentBatchPairs);
        totalPairsCreated += currentBatchPairs.length;
        currentBatchPairs = [];
      }
    }

    // 4. Handle "Leftover" User (Odd number of users)
    // If there is one user left at the end, pair them with a random user from the list
    if (shuffledUsers.length % 2 !== 0) {
      const leftoverUser = shuffledUsers[shuffledUsers.length - 1];

      // Pick a random receiver from the existing list (excluding themselves)
      // Since the array is already shuffled, index 0 is effectively random relative to the last user.
      const randomReceiver = shuffledUsers[0];

      currentBatchPairs.push({
        sender: leftoverUser,
        receiver: randomReceiver,
      });
      logger.info(
        `Odd number of users detected. Paired leftover user ${leftoverUser._id} with ${randomReceiver._id}`
      );
    }

    // Flush remaining pairs
    if (currentBatchPairs.length > 0) {
      await this.createAutoMessagesBatch(currentBatchPairs);
      totalPairsCreated += currentBatchPairs.length;
    }

    logger.info(
      `Planner job completed: Created ${totalPairsCreated} auto messages.`
    );
    return { success: true, count: totalPairsCreated };
  }

  /**
   * Helper: Bulk inserts AutoMessage documents
   */
  async createAutoMessagesBatch(pairs) {
    const messages = await this._getAutomatedMessages();

    const autoMessages = pairs.map(({ sender, receiver }) => ({
      sender: sender._id,
      receiver: receiver._id,
      content: messages[Math.floor(Math.random() * messages.length)],
      sendDate: this.generateRandomSendDate(),
      isQueued: false,
      isSent: false,
    }));

    await this.autoMessageRepository.bulkCreateMessages(autoMessages);
  }

  async producer() {
    const currentDate = new Date();
    const pendingMessages =
      await this.autoMessageRepository.findPendingMessages(currentDate);

    if (pendingMessages.length === 0) {
      return;
    }

    logger.info(
      `Producer job: Found ${pendingMessages.length} pending messages`
    );

    const messageIds = [];

    for (const autoMessage of pendingMessages) {
      try {
        await this.queueService.publishToQueue(
          QUEUE_NAMES.MESSAGE_SENDING,
          {
            senderId: autoMessage.sender.id,
            receiverId: autoMessage.receiver.id,
            content: autoMessage.content,
            autoMessageId: autoMessage.id,
          },
          {
            persistent: true,
            messageId: autoMessage.id,
          }
        );

        messageIds.push(autoMessage.id);
      } catch (error) {
        logger.error(
          `Error publishing message ${autoMessage.id} to queue:`,
          error
        );
      }
    }

    if (messageIds.length > 0) {
      await this.autoMessageRepository.markMessagesAsQueued(messageIds);
      logger.info(`Producer job: Queued ${messageIds.length} messages`);
    }
  }

  async consumer() {
    logger.info("Starting consumer: Listening to message_sending_queue");

    await this.queueService.consumeQueue(
      QUEUE_NAMES.MESSAGE_SENDING,
      async (data, { messageId, retryCount, correlationId }) => {
        const log = correlationId
          ? logger.withCorrelationId(correlationId)
          : logger;
        const { senderId, receiverId, content, autoMessageId } = data;

        // Idempotency check
        const isAlreadySent =
          await this.autoMessageRepository.isMessageAlreadySent(autoMessageId);
        if (isAlreadySent) {
          log.info(
            `Consumer: Auto message ${autoMessageId} already processed, skipping (idempotency check)`
          );
          return;
        }

        let conversation =
          await this.conversationRepository.findConversationByParticipants([
            senderId,
            receiverId,
          ]);

        if (!conversation) {
          conversation = await this.conversationRepository.createConversation([
            senderId,
            receiverId,
          ]);
        }

        const message = await this.messageService.createMessage({
          conversationId: conversation.id,
          senderId,
          content,
        });

        // Broadcast to all participants directly (not just room)
        // This ensures participants receive messages even if they haven't joined the room yet
        if (this.socketService) {
          try {
            const io = this.socketService.getIO();

            /** @type {MessageReceivedPayload} */
            const messageReceivedPayload = {
              message,
            };

            // Get all sockets and emit to participants directly
            const sockets = await io.fetchSockets();
            const participantIds = conversation.participants.map((p) =>
              p.toString()
            );

            for (const participantId of participantIds) {
              const participantSockets = sockets.filter(
                (s) => s.userId === participantId
              );
              for (const participantSocket of participantSockets) {
                participantSocket.emit(
                  "message_received",
                  messageReceivedPayload
                );
              }
            }
          } catch (error) {
            // SocketService not initialized or unavailable - log warning but continue
            log.warn(
              `SocketService not available for broadcasting message ${autoMessageId}:`,
              error.message
            );
          }
        }

        await this.autoMessageRepository.markMessageAsSent(autoMessageId);

        log.info(`Consumer: Processed auto message ${autoMessageId}`);
      }
    );
  }
}

module.exports = AutomatedMessagingService;
