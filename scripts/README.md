# Scripts

This directory contains utility scripts for development and maintenance.

## reset-local-services.js

Resets all local development services (MongoDB, RabbitMQ, Redis, Elasticsearch) by clearing all data.

### ⚠️ WARNING

This script will **DELETE ALL DATA** from your local services:

- **MongoDB**: Drops all collections in the database
- **RabbitMQ**: Purges all queues (removes all messages)
- **Redis**: Flushes all keys (deletes all cached data)
- **Elasticsearch**: Deletes all indices (removes all indexed messages)

### Usage

#### Option 1: Using npm script (recommended)

```bash
npm run reset:local
```

#### Option 2: Direct execution

```bash
# Show warning (requires --confirm flag)
node scripts/reset-local-services.js

# Actually reset services
node scripts/reset-local-services.js --confirm
```

### What it does

1. **MongoDB**

   - Connects to the database specified in `MONGODB_URI` (default: `mongodb://localhost:27017/nodelab`)
   - Lists all collections
   - Drops each collection

2. **RabbitMQ**

   - Connects to RabbitMQ specified in `RABBITMQ_URL` (default: `amqp://localhost:5672`)
   - Purges all queues:
     - `message_sending_queue`
     - `message_sending_wait_queue`
     - `message_sending_dlq`
     - `message_indexing_queue`

3. **Redis**

   - Connects to Redis specified in `REDIS_HOST` and `REDIS_PORT` (default: `localhost:6379`)
   - Executes `FLUSHALL` to delete all keys from all databases

4. **Elasticsearch**
   - Connects to Elasticsearch specified in `ELASTICSEARCH_NODE` (default: `http://localhost:9200`)
   - Deletes all indices (including the main `messages` index)

### Environment Variables

The script uses the same environment variables as the main application:

- `MONGODB_URI` - MongoDB connection string (default: `mongodb://localhost:27017/nodelab`)
- `RABBITMQ_URL` - RabbitMQ connection URL (default: `amqp://localhost:5672`)
- `REDIS_HOST` - Redis host (default: `localhost`)
- `REDIS_PORT` - Redis port (default: `6379`)
- `REDIS_PASSWORD` - Redis password (optional)
- `ELASTICSEARCH_NODE` - Elasticsearch node URL (default: `http://localhost:9200`)

### Example Output

```
╔══════════════════════════════════════════════════════════════╗
║         Local Services Reset Script                           ║
║         This will DELETE ALL DATA from local services        ║
╚══════════════════════════════════════════════════════════════╝

━━━ Resetting MongoDB ━━━
ℹ Connecting to MongoDB: mongodb://localhost:27017/nodelab
ℹ Found 5 collection(s)
ℹ Dropping collection: users
ℹ Dropping collection: conversations
ℹ Dropping collection: messages
ℹ Dropping collection: automessages
ℹ Dropping collection: outboxes
✓ Dropped 5 collection(s)
✓ MongoDB reset completed

━━━ Resetting RabbitMQ ━━━
ℹ Connecting to RabbitMQ: amqp://localhost:5672
ℹ Purging 4 queue(s)
ℹ Purged queue "message_sending_queue": 0 message(s) removed
ℹ Purged queue "message_sending_wait_queue": 0 message(s) removed
ℹ Purged queue "message_sending_dlq": 0 message(s) removed
ℹ Purged queue "message_indexing_queue": 0 message(s) removed
✓ RabbitMQ reset completed

━━━ Resetting Redis ━━━
ℹ Connecting to Redis: localhost:6379
ℹ Found 15 key(s) in Redis
✓ Flushed all 15 key(s) from Redis
✓ Redis reset completed

━━━ Resetting Elasticsearch ━━━
ℹ Connecting to Elasticsearch: http://localhost:9200
ℹ Elasticsearch cluster status: green
ℹ Found 1 index/indices to delete
ℹ Deleted index: messages
✓ Elasticsearch reset completed

━━━ Reset Summary ━━━
✓ MONGODB: Reset successful
✓ RABBITMQ: Reset successful
✓ REDIS: Reset successful
✓ ELASTICSEARCH: Reset successful

Total time: 2.34s

✓ All services reset successfully!
```

### Error Handling

The script will continue even if one service fails. At the end, it will show a summary of which services succeeded and which failed.

### When to Use

- Starting fresh development
- Testing database migrations
- Clearing test data
- Debugging data consistency issues
- Before running integration tests

### Safety Features

- Requires `--confirm` flag to prevent accidental execution
- Shows clear warnings about data deletion
- Continues with other services even if one fails
- Provides detailed error messages for troubleshooting
