const amqp = require('amqplib');
const logger = require('./logger');

let connection = null;
let channel = null;

const ensureChannel = async () => {
  if (!channel || channel.closed) {
    channel = await connection.createChannel();
    // Re-attach error handlers
    channel.on('error', (error) => {
      if (error.code !== 406) {
        logger.warn('Channel error:', error);
      }
    });
    channel.on('close', () => {
      // Channel was closed
    });
  }
  return channel;
};

const assertQueueWithRetry = async (queueName, options) => {
  // Try to assert the queue with correct arguments
  try {
    const currentChannel = await ensureChannel();
    await currentChannel.assertQueue(queueName, options);
    logger.info(`Queue ${queueName} asserted successfully`);
  } catch (error) {
    // If assertion fails due to parameter mismatch (PRECONDITION_FAILED), handle based on environment
    if (error.code === 406) {
      const isDevelopment = process.env.NODE_ENV === 'development';
      
      if (isDevelopment) {
        // In development only, allow deletion and recreation for convenience
        logger.warn(
          `Queue ${queueName} assertion failed due to parameter mismatch. ` +
          `Deleting and recreating queue (development mode only).`,
          { queueName, options, error: error.message }
        );
        
        let deleteChannel = null;
        try {
          // Close current channel if it exists
          if (channel && !channel.closed) {
            await channel.close().catch(() => {
              // Ignore errors when closing
            });
          }
        } catch (closeError) {
          // Ignore
        }
        
        // Create a new channel for deletion
        deleteChannel = await connection.createChannel();
        try {
          await deleteChannel.deleteQueue(queueName);
          logger.info(`Deleted queue ${queueName} using new channel`);
        } catch (deleteError2) {
          // Queue might not exist (404) or already deleted, which is fine
          if (deleteError2.code !== 404) {
            logger.warn(`Error deleting queue ${queueName}:`, deleteError2);
          }
        } finally {
          if (deleteChannel && !deleteChannel.closed) {
            await deleteChannel.close().catch(() => {});
          }
        }
        
        // Recreate main channel
        channel = await connection.createChannel();
        // Re-attach error handlers
        channel.on('error', (error) => {
          if (error.code !== 406) {
            logger.warn('Channel error:', error);
          }
        });
        channel.on('close', () => {
          // Channel was closed
        });
        
        // Retry assertion after deletion
        await channel.assertQueue(queueName, options);
        logger.info(`Queue ${queueName} recreated successfully`);
      } else {
        // In all other environments (staging, test, production), never auto-delete queues
        logger.fatal(
          `Queue ${queueName} assertion failed due to parameter mismatch. ` +
          `This indicates the queue exists with different parameters. ` +
          `Auto-deletion is disabled in non-development environments to prevent data loss. ` +
          `Please manually migrate the queue or contact DevOps. ` +
          `Error: ${error.message}`,
          { queueName, options, error: error.message }
        );
        throw new Error(
          `Queue ${queueName} parameter mismatch in ${process.env.NODE_ENV || 'non-development'} environment. Manual migration required. ` +
          `Original error: ${error.message}`
        );
      }
    } else if (error.message?.includes('Channel closed') || error.message?.includes('closed by server')) {
      // If assertion fails due to channel issues, try recreating channel
      try {
        if (channel && !channel.closed) {
          await channel.close().catch(() => {});
        }
      } catch (closeError) {
        // Ignore
      }
      
      channel = await connection.createChannel();
      // Re-attach error handlers
      channel.on('error', (error) => {
        if (error.code !== 406) {
          logger.warn('Channel error:', error);
        }
      });
      channel.on('close', () => {
        // Channel was closed
      });
      
      await channel.assertQueue(queueName, options);
      logger.info(`Queue ${queueName} recreated successfully after channel recreation`);
    } else {
      // Other errors should be thrown as-is
      throw error;
    }
  }
};

const connectRabbitMQ = async () => {
  try {
    const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
    const { QUEUE_NAMES, RETRY_DELAY_BASE_MS } = require('../utils/constants');
    
    connection = await amqp.connect(url);
    channel = await connection.createChannel();
    
    // Handle channel errors (like PRECONDITION_FAILED that closes the channel)
    channel.on('error', (error) => {
      // Errors are logged but we handle them in assertQueueWithRetry
      if (error.code !== 406) {
        logger.warn('Channel error:', error);
      }
    });
    
    channel.on('close', () => {
      // Channel was closed, we'll recreate it in assertQueueWithRetry if needed
    });

    // Declare wait queue with TTL and DLX that routes back to main queue
    await assertQueueWithRetry(QUEUE_NAMES.MESSAGE_SENDING_WAIT, {
      durable: true,
      arguments: {
        'x-message-ttl': RETRY_DELAY_BASE_MS,
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': QUEUE_NAMES.MESSAGE_SENDING,
      },
    });

    // Declare main queue with DLX that routes to wait queue
    await assertQueueWithRetry(QUEUE_NAMES.MESSAGE_SENDING, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': QUEUE_NAMES.MESSAGE_SENDING_WAIT,
      },
    });

    // Declare dead letter queue
    await assertQueueWithRetry(QUEUE_NAMES.MESSAGE_SENDING_DLQ, {
      durable: true,
    });

    // Declare message indexing queue
    await assertQueueWithRetry(QUEUE_NAMES.MESSAGE_INDEXING, {
      durable: true,
    });

    logger.info('RabbitMQ connected successfully');
  } catch (error) {
    logger.error('RabbitMQ connection error:', error);
    throw error;
  }
};

const getChannel = () => {
  if (!channel) {
    throw new Error('RabbitMQ channel not initialized. Call connectRabbitMQ first.');
  }
  return channel;
};

const getConnection = () => {
  if (!connection) {
    throw new Error('RabbitMQ connection not initialized. Call connectRabbitMQ first.');
  }
  return connection;
};

const closeRabbitMQ = async () => {
  try {
    if (channel) {
      await channel.close();
      channel = null;
    }
    if (connection) {
      await connection.close();
      connection = null;
    }
    logger.info('RabbitMQ disconnected');
  } catch (error) {
    logger.error('Error closing RabbitMQ connection:', error);
  }
};

module.exports = {
  connectRabbitMQ,
  getChannel,
  getConnection,
  closeRabbitMQ,
};

