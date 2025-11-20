# Real-Time Messaging Backend API

A production-grade Node.js backend system for a real-time messaging application with WebSocket support, automated messaging, and Elasticsearch-powered search capabilities.

## Table of Contents

- [What is This?](#what-is-this)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Starting the Server](#starting-the-server)
- [API Documentation](#api-documentation)
- [Usage](#usage)
- [Development](#development)
- [Project Structure](#project-structure)
- [Background Jobs](#background-jobs)
- [WebSocket Events](#websocket-events)
- [Troubleshooting](#troubleshooting)

## What is This?

This is a comprehensive backend API for a real-time messaging platform that enables:

- **Direct Conversations**: Users can create and participate in one-on-one conversations
- **Real-Time Messaging**: Instant message delivery via WebSocket connections (Socket.IO)
- **Automated Messaging System**: A "shuffle & match" algorithm that automatically pairs users and sends scheduled messages
- **Full-Text Search**: Elasticsearch-powered search across all messages
- **User Authentication**: JWT-based authentication with refresh tokens
- **Online Status Tracking**: Real-time user online/offline status via Redis
- **Message Read Receipts**: Track message read status
- **Typing Indicators**: Real-time typing status notifications

The system follows a strict layered architecture (Controller → Service → Repository → Database) and implements production-ready features like rate limiting, security headers, error tracking, and structured logging.

## Features

### Core Features

- ✅ RESTful API with Express.js
- ✅ Real-time WebSocket communication (Socket.IO)
- ✅ JWT authentication with refresh tokens
- ✅ Token blacklisting with Redis
- ✅ User registration and profile management
- ✅ Conversation management
- ✅ Message sending and receiving
- ✅ Message read receipts
- ✅ Typing indicators
- ✅ Online user tracking
- ✅ Full-text message search (Elasticsearch)
- ✅ Automated background messaging system
- ✅ Queue-based message processing (RabbitMQ)
- ✅ Dead Letter Queue (DLQ) for failed messages
- ✅ Outbox pattern for eventual consistency
- ✅ Correlation ID tracking for distributed tracing
- ✅ Rate limiting
- ✅ Security headers (Helmet)
- ✅ Structured logging (Winston)
- ✅ Error tracking (Sentry)
- ✅ API documentation (Swagger/OpenAPI)
- ✅ AsyncAPI specification for Socket.IO events
- ✅ TypeScript type generation from AsyncAPI

### Background Automation

The system includes an automated "shuffle & match" messaging system that:

1. **Planner Job** (triggered via internal API endpoint): Pairs active users and creates scheduled messages
2. **Producer Job** (runs every minute): Queues messages that are due to be sent
3. **Consumer Worker** (always running): Processes queued messages and delivers them
4. **Outbox Poller** (runs every 5 seconds with event-driven processing): Processes pending outbox events for eventual consistency
5. **Outbox Cleanup** (runs daily at 3:00 AM): Removes completed outbox events older than 7 days

## Technology Stack

### Core

- **Runtime**: Node.js (LTS)
- **Framework**: Express.js 4.x
- **Language**: JavaScript (ES6+)
- **Module System**: CommonJS

### Databases & Storage

- **Primary Database**: MongoDB (via Mongoose ODM)
- **Cache/Session Store**: Redis (ioredis)
- **Search Engine**: Elasticsearch/OpenSearch
- **Message Broker**: RabbitMQ (amqplib)

### Real-Time

- **WebSocket**: Socket.IO 4.x

### Authentication & Security

- **JWT**: jsonwebtoken
- **Password Hashing**: bcryptjs
- **Security Headers**: helmet
- **Rate Limiting**: express-rate-limit

### Validation & Logging

- **Validation**: Joi
- **Logging**: winston
- **Error Tracking**: @sentry/node

### Background Processing

- **Cron Jobs**: node-cron
- **Queue Management**: RabbitMQ with DLQ support

### Documentation

- **API Docs**: swagger-jsdoc, swagger-ui-express

## Architecture

The application follows a strict layered architecture:

```
Controller → Service → Repository → Database
```

### Layer Responsibilities

- **Controllers**: Handle HTTP requests/responses, input validation, call services
- **Services**: Stateless business logic, orchestration
- **Repositories**: Data access layer, encapsulate database operations
- **Database**: MongoDB via Mongoose models

### Key Principles

- **SOLID Principles**: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion
- **DRY**: Don't Repeat Yourself
- **Separation of Concerns**: Clear boundaries between layers
- **Type Safety**: Proper validation and error handling
- **Production-Ready**: Error handling, logging, monitoring
- **Eventual Consistency**: Outbox pattern for reliable message publishing
- **Distributed Tracing**: Correlation IDs for request tracking across services

## Prerequisites

Before installing, ensure you have the following installed:

- **Node.js**: v16.x or higher (LTS recommended)
- **npm**: v7.x or higher (comes with Node.js)
- **MongoDB**: v5.x or higher
- **Redis**: v6.x or higher
- **RabbitMQ**: v3.8.x or higher
- **Elasticsearch**: v7.x or higher (or OpenSearch compatible)

### Installing Prerequisites

#### macOS (using Homebrew)

```bash
# Install Node.js
brew install node

# Install MongoDB
brew tap mongodb/brew
brew install mongodb-community

# Install Redis
brew install redis

# Install RabbitMQ
brew install rabbitmq

# Install Elasticsearch
brew install elasticsearch
```

#### Linux (Ubuntu/Debian)

```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install MongoDB
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt-get update
sudo apt-get install -y mongodb-org

# Install Redis
sudo apt-get install redis-server

# Install RabbitMQ
sudo apt-get install rabbitmq-server

# Install Elasticsearch
wget https://artifacts.elastic.co/downloads/elasticsearch/elasticsearch-7.17.0-amd64.deb
sudo dpkg -i elasticsearch-7.17.0-amd64.deb
```

#### Docker (Alternative)

You can use Docker Compose to run all services. Create a `docker-compose.yml`:

```yaml
version: "3.8"

services:
  mongodb:
    image: mongo:6
    ports:
      - "27017:27017"
    volumes:
      - mongodb_data:/data/db

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  rabbitmq:
    image: rabbitmq:3-management
    ports:
      - "5672:5672"
      - "15672:15672"
    environment:
      RABBITMQ_DEFAULT_USER: guest
      RABBITMQ_DEFAULT_PASS: guest

  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:7.17.0
    environment:
      - discovery.type=single-node
      - "ES_JAVA_OPTS=-Xms512m -Xmx512m"
    ports:
      - "9200:9200"
    volumes:
      - es_data:/usr/share/elasticsearch/data

volumes:
  mongodb_data:
  es_data:
```

Then run:

```bash
docker-compose up -d
```

## Installation

### Step 1: Clone the Repository

```bash
git clone <repository-url>
cd nodelab
```

### Step 2: Install Dependencies

```bash
npm install
```

This will install all required dependencies listed in `package.json`.

### Step 3: Set Up Environment Variables

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# MongoDB
MONGODB_URI=mongodb://localhost:27017/nodelab

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# RabbitMQ
RABBITMQ_URL=amqp://localhost:5672

# Elasticsearch
ELASTICSEARCH_NODE=http://localhost:9200

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Sentry (Optional - for error tracking)
SENTRY_DSN=
SENTRY_ENVIRONMENT=development

# Internal API (Required for internal routes)
INTERNAL_API_KEY=your-internal-api-key-change-in-production

# Logging
LOG_LEVEL=info

# CORS
CORS_ORIGIN=*
```

**Important**:

- Change `JWT_SECRET` to a strong, random string in production!
- Set `INTERNAL_API_KEY` to a secure value for internal API endpoints
- In production, set `CORS_ORIGIN` to your actual frontend domain (not `*`)

### Step 4: Start Required Services

Ensure all required services are running:

```bash
# Start MongoDB
mongod

# Start Redis
redis-server

# Start RabbitMQ
rabbitmq-server

# Start Elasticsearch
elasticsearch
```

Or if using Docker:

```bash
docker-compose up -d
```

## Configuration

### Environment Variables

| Variable             | Description                           | Default                                          | Required                          |
| -------------------- | ------------------------------------- | ------------------------------------------------ | --------------------------------- |
| `PORT`               | Server port                           | `3000`                                           | No                                |
| `NODE_ENV`           | Environment (development/production)  | `development`                                    | No                                |
| `MONGODB_URI`        | MongoDB connection string             | `mongodb://localhost:27017/nodelab`              | No                                |
| `REDIS_HOST`         | Redis host                            | `localhost`                                      | No                                |
| `REDIS_PORT`         | Redis port                            | `6379`                                           | No                                |
| `REDIS_PASSWORD`     | Redis password                        | -                                                | No                                |
| `RABBITMQ_URL`       | RabbitMQ connection URL               | `amqp://localhost:5672`                          | No                                |
| `ELASTICSEARCH_NODE` | Elasticsearch node URL                | `http://localhost:9200`                          | No                                |
| `JWT_SECRET`         | Secret key for JWT signing            | `your-super-secret-jwt-key-change-in-production` | **Yes** (change in production)    |
| `JWT_ACCESS_EXPIRY`  | Access token expiry                   | `15m`                                            | No                                |
| `JWT_REFRESH_EXPIRY` | Refresh token expiry                  | `7d`                                             | No                                |
| `SENTRY_DSN`         | Sentry DSN for error tracking         | -                                                | No                                |
| `SENTRY_ENVIRONMENT` | Sentry environment                    | `NODE_ENV`                                       | No                                |
| `INTERNAL_API_KEY`   | Internal API key for job triggers     | -                                                | No (required for internal routes) |
| `CORS_ORIGIN`        | CORS allowed origin                   | `*` (allows all)                                 | No                                |
| `LOG_LEVEL`          | Logging level (error/warn/info/debug) | `info`                                           | No                                |

## Starting the Server

### Development Mode

```bash
npm run dev
```

This uses `nodemon` to automatically restart the server on file changes.

### Production Mode

```bash
npm start
```

### Verify Server is Running

1. Check the console for successful connection messages:

   ```
   MongoDB connected successfully
   Redis connected successfully
   RabbitMQ connected successfully
   Elasticsearch index "messages" created successfully
   Server running on port 3000
   ```

2. Test the health endpoint:

   ```bash
   curl http://localhost:3000/health
   ```

3. Visit the API documentation:
   ```
   http://localhost:3000/api-docs
   ```

## API Documentation

### Swagger UI

Interactive API documentation is available at:

```
http://localhost:3000/api-docs
```

### OpenAPI JSON Spec

The OpenAPI specification in JSON format:

```
http://localhost:3000/api-docs.json
```

This endpoint can be used for:

- API client generation (e.g., with Orval)
- Importing into API testing tools (Postman, Insomnia)
- Integration with API gateways

### AsyncAPI YAML Spec

The AsyncAPI specification in YAML format:

```
http://localhost:3000/asyncapi.yaml
```

This endpoint can be used for:

- Generating TypeScript models for Socket.IO events
- Frontend client code generation
- Documentation and validation tools

See [FRONTEND_CLIENT_GUIDE.md](./FRONTEND_CLIENT_GUIDE.md) for instructions on generating TypeScript clients using Orval and AsyncAPI.

## Usage

### Authentication

#### Register a New User

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe",
    "email": "john@example.com",
    "password": "securepassword123"
  }'
```

#### Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "password": "securepassword123"
  }'
```

Response:

```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "...",
      "username": "johndoe",
      "email": "john@example.com"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

#### Get Current User Profile

```bash
curl -X GET http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer <accessToken>"
```

#### Refresh Access Token

```bash
curl -X POST http://localhost:3000/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "<refreshToken>"
  }'
```

### Conversations

#### Get All Conversations

```bash
curl -X GET "http://localhost:3000/api/conversations?limit=20&offset=0" \
  -H "Authorization: Bearer <accessToken>"
```

#### Create a New Conversation

```bash
curl -X POST http://localhost:3000/api/conversations \
  -H "Authorization: Bearer <accessToken>" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "<other_user_id>"
  }'
```

#### Get Messages in a Conversation

```bash
curl -X GET "http://localhost:3000/api/conversations/<conversationId>/messages?page=1&pageSize=20" \
  -H "Authorization: Bearer <accessToken>"
```

#### Search Messages in a Conversation

```bash
curl -X GET "http://localhost:3000/api/conversations/<conversationId>/messages/search?q=search+term&page=1&pageSize=20" \
  -H "Authorization: Bearer <accessToken>"
```

### Messages

#### Global Message Search

```bash
curl -X GET "http://localhost:3000/api/messages/search?q=search+term&page=1&pageSize=20" \
  -H "Authorization: Bearer <accessToken>"
```

### Debug Endpoints

#### Get Online Users

```bash
curl -X GET http://localhost:3000/api/debug/online-users \
  -H "Authorization: Bearer <accessToken>"
```

#### Get Online User Count

```bash
curl -X GET http://localhost:3000/api/debug/online-count \
  -H "Authorization: Bearer <accessToken>"
```

#### Check User Online Status

```bash
curl -X GET http://localhost:3000/api/debug/online-status/<userId> \
  -H "Authorization: Bearer <accessToken>"
```

### Internal API Endpoints

These endpoints require an internal API key for authentication.

#### Trigger Planner Job

```bash
curl -X POST http://localhost:3000/api/internal/jobs/planner \
  -H "x-internal-api-key: <INTERNAL_API_KEY>"
```

Or using the root-level route:

```bash
curl -X POST http://localhost:3000/jobs/planner \
  -H "x-internal-api-key: <INTERNAL_API_KEY>"
```

**Note**: The `INTERNAL_API_KEY` must be set in your `.env` file.

## Development

### Project Structure

```
nodelab/
├── config/              # Configuration files
│   ├── automated-messages.json
│   ├── automatedMessages.js
│   ├── database.js      # MongoDB connection
│   ├── elasticsearch.js # Elasticsearch client
│   ├── env.js           # Environment validation
│   ├── logger.js        # Winston logger setup
│   ├── rabbitmq.js      # RabbitMQ connection
│   └── redis.js         # Redis client
├── controllers/         # HTTP request handlers
│   ├── AuthController.js
│   ├── ConversationController.js
│   ├── JobController.js
│   ├── MessageSearchController.js
│   └── UserController.js
├── jobs/                # Background jobs
│   ├── consumer.js      # RabbitMQ consumer
│   ├── outboxPoller.js  # Outbox pattern poller
│   ├── planner.js       # User pairing job
│   └── producer.js      # Message queue producer
├── middleware/          # Express middleware
│   ├── auth.js          # JWT authentication
│   ├── correlationId.js # Correlation ID tracking
│   ├── errorHandler.js  # Global error handler
│   ├── internalAuth.js  # Internal API authentication
│   ├── rateLimiter.js   # Rate limiting
│   └── validator.js     # Request validation
├── models/              # Mongoose models
│   ├── AutoMessage.js
│   ├── Conversation.js
│   ├── Message.js
│   ├── Outbox.js        # Outbox pattern model
│   └── User.js
├── repositories/        # Data access layer
│   ├── AutoMessageRepository.js
│   ├── ConversationRepository.js
│   ├── MessageRepository.js
│   ├── OutboxRepository.js
│   ├── SearchRepository.js
│   └── UserRepository.js
├── routes/              # Express routes
│   ├── auth.js
│   ├── conversations.js
│   ├── debug.js
│   ├── internal.js      # Internal API routes
│   ├── messages.js
│   └── user.js
├── services/            # Business logic layer
│   ├── AuthService.js
│   ├── AutomatedMessagingService.js
│   ├── ConversationService.js
│   ├── DebugService.js
│   ├── MessageService.js
│   ├── OutboxService.js
│   ├── QueueService.js
│   ├── RedisService.js
│   ├── SearchService.js
│   ├── SocketService.js
│   └── UserService.js
├── socket/              # Socket.IO handlers
│   └── handlers/
│       ├── messageHandler.js
│       ├── presenceHandler.js
│       ├── roomHandler.js
│       └── typingHandler.js
├── types/               # TypeScript type definitions
│   └── asyncapi-types/ # Generated from AsyncAPI spec
│       ├── ErrorPayload.ts
│       ├── JoinRoomPayload.ts
│       ├── Message.ts
│       ├── MessageReceivedPayload.ts
│       ├── MessagesReadPayload.ts
│       ├── ReadMessagePayload.ts
│       ├── SendMessagePayload.ts
│       ├── TypingPayload.ts
│       ├── User.ts
│       ├── UserOfflinePayload.ts
│       ├── UserOnlinePayload.ts
│       └── UserTypingPayload.ts
├── utils/               # Utility functions
│   ├── asyncHandler.js  # Async error handler wrapper
│   ├── constants.js
│   └── mongooseIdTransform.js
├── validators/          # Joi validation schemas
│   ├── auth.js
│   ├── conversation.js
│   ├── socket.js
│   └── user.js
├── scripts/             # Utility scripts
│   ├── README.md
│   └── reset-local-services.js
├── tests/               # Test files
│   └── performance/
│       ├── artillery-socket-test.yaml
│       ├── k6-api-test.js
│       ├── socket-auth-helper.js
│       └── test-data/
├── server.js            # Application entry point
├── swagger.js           # Swagger/OpenAPI configuration
├── asyncapi.yaml        # AsyncAPI specification (Socket.IO events)
├── package.json
└── README.md
```

### Development Workflow

1. **Start Development Server**:

   ```bash
   npm run dev
   ```

2. **Make Changes**: Edit files in the appropriate layer

   - Controllers: HTTP handling
   - Services: Business logic
   - Repositories: Database operations
   - Models: Data schemas

3. **Test Changes**: Use the Swagger UI or API client to test endpoints

4. **Check Logs**: Monitor console output and log files

### Adding New Features

#### Adding a New Endpoint

1. **Create/Update Model** (if needed):

   ```javascript
   // models/NewModel.js
   const mongoose = require("mongoose");

   const newModelSchema = new mongoose.Schema(
     {
       // fields
     },
     { timestamps: true }
   );

   module.exports = mongoose.model("NewModel", newModelSchema);
   ```

2. **Create Repository**:

   ```javascript
   // repositories/NewModelRepository.js
   const NewModel = require("../models/NewModel");

   class NewModelRepository {
     static async create(data) {
       return await NewModel.create(data);
     }
     // ... other methods
   }

   module.exports = NewModelRepository;
   ```

3. **Create Service**:

   ```javascript
   // services/NewModelService.js
   const NewModelRepository = require("../repositories/NewModelRepository");

   class NewModelService {
     static async createNewModel(data) {
       // Business logic
       return await NewModelRepository.create(data);
     }
   }

   module.exports = NewModelService;
   ```

4. **Create Controller**:

   ```javascript
   // controllers/NewModelController.js
   const NewModelService = require("../services/NewModelService");
   const asyncHandler = require("../utils/asyncHandler");

   class NewModelController {
     create = asyncHandler(async (req, res) => {
       const result = await NewModelService.createNewModel(req.body);
       res.json({ success: true, data: result });
     });
   }

   module.exports = NewModelController;
   ```

5. **Create Route**:

   ```javascript
   // routes/newmodel.js
   const express = require("express");
   const router = express.Router();
   const authenticate = require("../middleware/auth");
   const validate = require("../middleware/validator");
   const NewModelController = require("../controllers/NewModelController");

   router.post("/", authenticate, validate, NewModelController.create);

   module.exports = router;
   ```

6. **Register Route in server.js**:

   ```javascript
   const newModelRoutes = require("./routes/newmodel");
   app.use("/api/newmodel", newModelRoutes);
   ```

7. **Add Swagger Documentation**:
   Add JSDoc comments to your controller methods following the existing pattern.

### Code Style Guidelines

- Use `async/await` for asynchronous operations
- Follow the layered architecture strictly
- Use `asyncHandler` wrapper for async route handlers (no manual try/catch needed)
- Validate and sanitize all inputs
- Handle errors properly and use the error handler middleware
- Use structured logging with Winston
- Use correlation IDs for distributed tracing
- Write self-documenting code with clear variable names
- Follow SOLID principles
- Keep functions small and focused
- Export classes, not instances (for testability)

### Testing

While this project doesn't include unit tests, you can test using:

1. **Swagger UI**: Interactive API testing at `/api-docs`
2. **Postman/Insomnia**: Import the OpenAPI spec
3. **cURL**: Command-line testing
4. **Frontend Client**: Use the generated client from Orval
5. **Performance Tests**: See `tests/performance/` directory for Artillery and k6 test configurations

### Utility Scripts

#### Reset Local Services

Reset all local development services (MongoDB, RabbitMQ, Redis, Elasticsearch):

```bash
npm run reset:local
```

Or with confirmation flag:

```bash
node scripts/reset-local-services.js --confirm
```

**Warning**: This will delete ALL data from local services!

### Debugging

1. **Check Logs**:

   - Console output (development)
   - Log files: `combined.log`, `error.log`

2. **Use Debug Endpoints**:

   - `/api/debug/online-users`
   - `/api/debug/online-count`
   - `/api/debug/online-status/:userId`

3. **Monitor Services**:
   - MongoDB: Check connection and queries
   - Redis: Monitor key operations
   - RabbitMQ: Check queue status at `http://localhost:15672`
   - Elasticsearch: Check indices at `http://localhost:9200/_cat/indices`

## Background Jobs

### Planner Job (API-Triggered)

- **Trigger**: Internal API endpoint `/api/internal/jobs/planner` or `/jobs/planner`
- **Purpose**: Pairs active users and creates scheduled messages
- **Location**: `jobs/planner.js`
- **Authentication**: Requires internal API key (see Internal Routes section)

### Producer Job (Every Minute)

- **Schedule**: `* * * * *` (every minute)
- **Purpose**: Queues messages that are due to be sent
- **Location**: `jobs/producer.js`

### Consumer Worker (Always Running)

- **Purpose**: Processes queued messages and delivers them
- **Location**: `jobs/consumer.js`
- **Queues**:
  - `message_sending_queue`: Main queue for automated messages
  - `message_sending_wait_queue`: Wait queue for retry with exponential backoff
  - `message_sending_dlq`: Dead letter queue for failed messages after max retries
  - `message_indexing_queue`: Queue for Elasticsearch indexing events

### Outbox Poller (Event-Driven + Cron Fallback)

- **Schedule**: Event-driven with 100ms debouncing + `*/5 * * * * *` (every 5 seconds) cron fallback
- **Purpose**: Processes pending outbox events for eventual consistency
- **Location**: `jobs/outboxPoller.js`
- **Features**:
  - Event-driven immediate processing with 100ms debouncing when new events are created
  - Cron fallback every 5 seconds for reliability
  - Atomic locking mechanism to prevent concurrent processing of the same event
  - Processes up to 50 events per cycle (configurable via `OUTBOX_CONFIG.BATCH_SIZE`)
  - Rescue job runs every 5 minutes to reset stuck events (events in "processing" status for more than 10 minutes)

### Outbox Cleanup (Daily at 3:00 AM)

- **Schedule**: `0 3 * * *` (3:00 AM daily)
- **Purpose**: Removes completed outbox events older than 7 days
- **Location**: `jobs/outboxPoller.js`

### Outbox Rescue Job (Every 5 Minutes)

- **Schedule**: `*/5 * * * *` (every 5 minutes)
- **Purpose**: Resets stuck outbox events (events in "processing" status for more than 10 minutes) back to "pending" status
- **Location**: `jobs/outboxPoller.js`

## Architecture Patterns

### Outbox Pattern

The application implements the Outbox pattern to ensure eventual consistency when publishing events to RabbitMQ. This pattern guarantees that:

1. Database writes and event publishing are atomic (via MongoDB transactions)
2. Events are reliably published even if the application crashes
3. Failed events can be retried automatically

**How it works:**

1. When a service needs to publish an event, it writes to the `Outbox` collection within the same database transaction
2. The `OutboxService` processes pending events via the outbox poller using atomic locking (`findAndLockNextPendingEvent`)
3. Events are published to RabbitMQ with correlation ID tracking for distributed tracing
4. Events are marked as completed on success, or failed on error
5. A rescue job runs every 5 minutes to reset stuck events (events in "processing" status for more than 10 minutes)
6. Completed events older than 7 days are cleaned up automatically
7. Event-driven processing with 100ms debouncing ensures immediate processing of new events

**Key Components:**

- `models/Outbox.js`: Outbox event model
- `repositories/OutboxRepository.js`: Data access for outbox events (includes atomic locking via `findAndLockNextPendingEvent`)
- `services/OutboxService.js`: Business logic for processing outbox events (includes `resetStuckEvents` for recovery)
- `jobs/outboxPoller.js`: Background job that processes pending events (event-driven + cron fallback + rescue job)
- `utils/constants.js`: Configuration constants (OUTBOX_CONFIG, QUEUE_NAMES, etc.)

### Correlation ID Tracking

All requests, socket connections, and queue messages are assigned a correlation ID for distributed tracing. This allows tracking requests across services and helps with debugging in production.

- Correlation IDs are generated automatically (UUID v4) or extracted from `X-Correlation-ID` headers
- IDs are logged with all log entries using `logger.withCorrelationId(correlationId)`
- IDs are included in response headers for client tracking
- IDs are propagated through RabbitMQ message headers for end-to-end tracing
- Outbox events preserve correlation IDs from the original request

## AsyncAPI Documentation

All WebSocket event definitions are managed in the `asyncapi.yaml` specification file, which serves as the single source of truth for all real-time events. This specification is used to generate documentation, server-side types, and client-side code.

### Specification File

The AsyncAPI specification is located at:

- **File**: `asyncapi.yaml` (root directory)
- **Format**: AsyncAPI 3.0.0
- **Protocol**: Socket.IO 4.x

### Viewing the Specification

You can view and validate the AsyncAPI specification using:

1. **AsyncAPI Studio** (Online): Upload `asyncapi.yaml` to [AsyncAPI Studio](https://studio.asyncapi.com/)
2. **AsyncAPI CLI**: Install and use the AsyncAPI CLI:
   ```bash
   npm install -g @asyncapi/cli
   asyncapi view asyncapi.yaml
   ```

### Code Generation

The `asyncapi.yaml` file is used to generate:

- **Server-Side Types**: Run `npm run generate:types:server` to generate TypeScript types in `./types/asyncapi-types/` for server-side handlers
- **Client-Side Code**: Frontend developers can generate type-safe Socket.IO clients using the AsyncAPI generator

For detailed instructions on client-side code generation, see [FRONTEND_CLIENT_GUIDE.md](./FRONTEND_CLIENT_GUIDE.md#socketio-client-code-generation).

### Specification Structure

The AsyncAPI specification includes:

- **Servers**: Development and production Socket.IO server configurations
- **Security**: JWT-based authentication scheme
- **Channels**: Root channel for all Socket.IO event multiplexing
- **Operations**: All client → server and server → client events
- **Components**: Complete message schemas for all events

### WebSocket Events

> **Note**: All WebSocket event definitions are managed in the `asyncapi.yaml` specification file, which is used to generate documentation and client/server types. Please refer to this file as the single source of truth.
>
> For client-side code generation and usage examples, see [FRONTEND_CLIENT_GUIDE.md](./FRONTEND_CLIENT_GUIDE.md#socketio-client-code-generation).

#### Socket.IO Handler Organization

Socket.IO event handlers are modularized in the `socket/handlers/` directory:

- **messageHandler.js**: Handles `send_message` and `read_message` events
- **roomHandler.js**: Handles `join_room` event
- **typingHandler.js**: Handles `typing` event
- **presenceHandler.js**: Handles presence-related events

All handlers are registered in `SocketService.js` during connection initialization.

#### Authentication

Socket.IO connections support multiple authentication methods:

1. **Auth Header/Query**: `socket.handshake.auth.token` or `socket.handshake.query.token`
2. **Secure Cookie** (BFF Pattern): Reads `accessToken` from cookies

Tokens are validated against the JWT secret and checked against the Redis blacklist.

## Troubleshooting

### Common Issues

#### MongoDB Connection Failed

**Error**: `MongoDB connection error`

**Solutions**:

1. Ensure MongoDB is running: `mongod` or `brew services start mongodb-community`
2. Check `MONGODB_URI` in `.env`
3. Verify MongoDB is accessible: `mongosh mongodb://localhost:27017`

#### Redis Connection Failed

**Error**: `Redis connection error`

**Solutions**:

1. Ensure Redis is running: `redis-server` or `brew services start redis`
2. Check `REDIS_HOST` and `REDIS_PORT` in `.env`
3. Test connection: `redis-cli ping` (should return `PONG`)

#### RabbitMQ Connection Failed

**Error**: `RabbitMQ connection error`

**Solutions**:

1. Ensure RabbitMQ is running: `rabbitmq-server` or `brew services start rabbitmq`
2. Check `RABBITMQ_URL` in `.env`
3. Verify management UI: `http://localhost:15672` (guest/guest)

#### Elasticsearch Connection Failed

**Error**: `Error initializing Elasticsearch index`

**Solutions**:

1. Ensure Elasticsearch is running: `elasticsearch` or `brew services start elasticsearch`
2. Check `ELASTICSEARCH_NODE` in `.env`
3. Verify Elasticsearch: `curl http://localhost:9200`

#### JWT Token Invalid

**Error**: `Unauthorized` or `Invalid token`

**Solutions**:

1. Ensure `JWT_SECRET` is set in `.env`
2. Check token expiry (default: 15 minutes for access token)
3. Use refresh token to get a new access token
4. Verify token is being sent in `Authorization: Bearer <token>` header

#### Port Already in Use

**Error**: `EADDRINUSE: address already in use`

**Solutions**:

1. Change `PORT` in `.env` to a different port
2. Find and kill the process using the port:
   ```bash
   # macOS/Linux
   lsof -ti:3000 | xargs kill -9
   ```

#### Rate Limiting Issues

**Error**: `Too many requests`

**Solutions**:

1. Wait for the rate limit window to reset
2. Adjust rate limit settings in `middleware/rateLimiter.js`
3. Use different IP or authentication for testing

### Getting Help

1. Check the logs: `combined.log` and `error.log`
2. Review the Swagger documentation: `http://localhost:3000/api-docs`
3. Check service status (MongoDB, Redis, RabbitMQ, Elasticsearch)
4. Verify environment variables in `.env`
5. Review the [INSTRUCTIONS.md](./INSTRUCTIONS.md) for detailed architecture guidelines
6. Check correlation IDs in logs for distributed tracing
7. Use debug endpoints to inspect online users and system state

## License

ISC

## Contributing

1. Follow the architecture guidelines in [INSTRUCTIONS.md](./INSTRUCTIONS.md)
2. Maintain the layered architecture (Controller → Service → Repository)
3. Add proper validation and error handling
4. Update Swagger documentation
5. Test thoroughly before submitting

---
