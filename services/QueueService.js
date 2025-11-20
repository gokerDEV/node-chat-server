const { getChannel } = require("../config/rabbitmq");
const logger = require("../config/logger");
const { generateCorrelationId } = require("../config/logger");
const { QUEUE_NAMES } = require("../utils/constants");

class QueueService {
  constructor() {
    this.consumerTags = new Map();
  }

  async publishToQueue(queueName, data, options = {}) {
    const channel = getChannel();
    const message = JSON.stringify(data);
    const persistent = options.persistent !== false;

    // Extract correlation ID from options or generate new one
    const correlationId = options.correlationId || generateCorrelationId();

    // Include correlation ID in message headers
    const messageOptions = {
      persistent,
      ...options,
      headers: {
        ...(options.headers || {}),
        "x-correlation-id": correlationId,
      },
    };

    const published = channel.publish(
      "",
      queueName,
      Buffer.from(message),
      messageOptions
    );

    if (!published) {
      throw new Error("Message could not be published to queue");
    }

    const log = logger.withCorrelationId(correlationId);
    log.info(`Message published to queue: ${queueName}`, { data });
    return true;
  }

  async consumeQueue(queueName, handler, options = {}) {
    const channel = getChannel();
    const prefetch = options.prefetch || 10;

    await channel.prefetch(prefetch);

    const result = await channel.consume(
      queueName,
      async (msg) => {
        if (!msg) {
          return;
        }

        const messageId =
          msg.properties.messageId || msg.properties.correlationId;
        const correlationId =
          (msg.properties.headers &&
            msg.properties.headers["x-correlation-id"]) ||
          generateCorrelationId();

        // Create logger with correlation ID for this message processing
        const log = logger.withCorrelationId(correlationId);

        // Parse JSON separately to catch parsing errors early
        let data;
        try {
          data = JSON.parse(msg.content.toString());
        } catch (parseError) {
          // Malformed JSON will never succeed, so send directly to DLQ without retrying
          log.error(
            `Malformed JSON in message from queue ${queueName}, sending to DLQ immediately`,
            {
              messageId,
              error: parseError.message,
            }
          );
          const parseErrorObj = new Error(
            `JSON parse error: ${parseError.message}`
          );
          await this.publishToDLQ(msg, parseErrorObj);
          channel.ack(msg);
          return;
        }

        try {
          await handler(data, { messageId, correlationId });

          channel.ack(msg);
          log.info(`Message processed successfully from queue: ${queueName}`, {
            messageId,
          });
        } catch (error) {
          log.error(`Error processing message from queue ${queueName}:`, error);

          // Do not requeue - rely on DLX to route failed messages to DLQ
          channel.nack(msg, false, false);
        }
      },
      {
        noAck: false,
      }
    );

    const consumerTag = result.consumerTag;
    this.consumerTags.set(queueName, consumerTag);
    logger.info(`Started consuming queue: ${queueName}`);
  }

  async publishToDLQ(msg, error) {
    const channel = getChannel();
    const dlqName = QUEUE_NAMES.MESSAGE_SENDING_DLQ;

    // Safely parse message content - if parsing fails, store raw content
    let originalMessage;
    try {
      originalMessage = JSON.parse(msg.content.toString());
    } catch (parseError) {
      // If message is already malformed, store raw content as string
      logger.warn(
        `Failed to parse message content in DLQ, storing raw content: ${parseError.message}`
      );
      originalMessage = msg.content.toString();
    }

    const dlqMessage = {
      originalMessage,
      error: {
        message: error.message,
        stack: error.stack,
      },
      timestamp: new Date().toISOString(),
      retryCount:
        (msg.properties.headers && msg.properties.headers["x-retry-count"]) ||
        0,
    };

    channel.publish("", dlqName, Buffer.from(JSON.stringify(dlqMessage)), {
      persistent: true,
    });

    logger.info(`Message moved to DLQ: ${dlqName}`);
  }

  async stopConsumer(queueName) {
    const consumerTag = this.consumerTags.get(queueName);
    if (consumerTag) {
      const channel = getChannel();
      await channel.cancel(consumerTag);
      this.consumerTags.delete(queueName);
      logger.info(`Stopped consuming queue: ${queueName}`);
    }
  }

  async stopAllConsumers() {
    const queueNames = Array.from(this.consumerTags.keys());
    await Promise.all(
      queueNames.map((queueName) => this.stopConsumer(queueName))
    );
  }
}

module.exports = QueueService;
