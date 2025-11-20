const { Client } = require('@elastic/elasticsearch');
const logger = require('./logger');

let esClient = null;

const getElasticsearchClient = () => {
  if (!esClient) {
    const node = process.env.ELASTICSEARCH_NODE || 'http://localhost:9200';
    
    esClient = new Client({
      node,
      maxRetries: 5,
      requestTimeout: 60000,
      sniffOnStart: false,
    });

    logger.info('Elasticsearch client initialized');
  }

  return esClient;
};

const initializeElasticsearchIndex = async () => {
  try {
    const client = getElasticsearchClient();
    const indexName = 'messages';

    const exists = await client.indices.exists({ index: indexName });

    if (!exists) {
      await client.indices.create({
        index: indexName,
        body: {
          mappings: {
            properties: {
              id: { type: 'keyword' },
              conversationId: { type: 'keyword' },
              senderId: { type: 'keyword' },
              participantIds: { type: 'keyword' },
              content: {
                type: 'text',
                analyzer: 'standard',
              },
              createdAt: { type: 'date' },
            },
          },
        },
      });

      logger.info(`Elasticsearch index "${indexName}" created successfully`);
    } else {
      logger.info(`Elasticsearch index "${indexName}" already exists`);
    }
  } catch (error) {
    logger.error('Error initializing Elasticsearch index:', error);
    throw error;
  }
};

module.exports = {
  getElasticsearchClient,
  initializeElasticsearchIndex,
};

