# 1. Executive Summary & Standards

You are tasked with building a production-grade backend system for a real-time messaging application that supports:

- Direct conversations between users.
- Real-time messaging via WebSockets.
- A background, automated “shuffle & match” messaging system orchestrated via cron and RabbitMQ.
- Search over messages using Elasticsearch.

## 1.1. Language & Runtime

- **Language:** JavaScript (Node.js, ES6+).
- **Runtime:** Node.js LTS.
- **Module System:** CommonJS (`require` / `module.exports`) is preferred for simplicity. ES Modules are acceptable only if used consistently across the codebase.

## 1.2. Architecture

You must strictly follow a layered architecture:

**Controller → Service → Repository → Database**

- **Constraints:**
  - **Controllers:** HTTP request/response handling, input validation & sanitization, mapping to Services, and standardized JSON responses. Use `asyncHandler` utility for async route handlers (no manual try/catch needed).
  - **Services:** Stateless business logic. No direct usage of `req` / `res` or Express objects.
  - **Repositories:** Data access only; encapsulate all usage of Mongoose models (and any direct MongoDB queries).
  - **Database:** MongoDB via Mongoose ODM.

### 1.2.1. Eventual Consistency (Outbox Pattern)

For reliable event publishing to RabbitMQ (e.g., Elasticsearch indexing), implement the **Outbox pattern**:

- When creating a message, write to both the Message collection AND the Outbox collection within the same MongoDB transaction.
- A background poller processes pending outbox events using atomic locking (`findAndLockNextPendingEvent`) to prevent race conditions.
- Event-driven processing with 100ms debouncing ensures immediate processing of new events.
- Cron fallback every 5 seconds provides reliability.
- A rescue job runs every 5 minutes to reset stuck events (events in "processing" status for more than 10 minutes).
- This ensures atomicity: if the database write succeeds, the event will eventually be published, even if the application crashes.

### 1.2.2. Distributed Tracing

Implement correlation ID tracking for distributed tracing:

- Generate correlation IDs automatically (UUID v4) or extract from `X-Correlation-ID` headers.
- Attach correlation IDs to all log entries using `logger.withCorrelationId(correlationId)`.
- Include correlation IDs in response headers for client tracking.
- Propagate correlation IDs through RabbitMQ message headers (`x-correlation-id`).
- Use correlation IDs in outbox events for end-to-end tracing across services.

## 1.3. Coding & Design Standards

- Follow SOLID principles.
- Avoid duplication (DRY).
- Use `async/await` consistently for asynchronous flows.
- Use `asyncHandler` utility wrapper for async route handlers (no manual try/catch needed).
- Implement centralized error handling middleware.
- Implement structured logging for all significant flows.
- Implement correlation ID tracking for distributed tracing.
- Write code as if it will run in production (handle edge cases, failures, and partial outages).
- Export classes, not instances (for testability and dependency injection).

## 1.4. Validation, Sanitization & Security

ALL incoming request data (body, params, query) MUST be:

1.  **Validated** using **Joi** (preferred) or **express-validator**.
2.  **Sanitized** to mitigate XSS and injection risks (e.g., trimming, escaping dangerous characters, strict type casting).

**Implement:**

- **Rate Limiting Middleware** (e.g., `express-rate-limit`) for authentication routes and sensitive endpoints.
- **Security Headers Middleware** using `helmet` (or equivalent).
- Proper **JWT-based authentication** and token blacklisting with Redis.
- Proper indexes and query patterns to avoid performance issues.
- **Error tracking integration** (e.g., Sentry or similar) for monitoring unhandled application errors.

---

# 2. Technology Stack & Infrastructure

## 2.1. Core Backend

- **Web Framework:** Express.js
- **Runtime:** Node.js
- **Database:** MongoDB (via Mongoose ODM)
- **ORM/ODM:** Mongoose

## 2.2. Messaging & Background Processing

- **Message Broker:** RabbitMQ (using `amqplib`).
- **Queues:**
  - `message_sending_queue`: Main queue for automated messages.
  - `message_sending_wait_queue`: Wait queue for retry with exponential backoff.
  - `message_sending_dlq`: Dead letter queue for failed messages after max retries.
  - `message_indexing_queue`: Queue for Elasticsearch indexing events.
- **Queue Configuration:** Queue names are defined in `utils/constants.js` as `QUEUE_NAMES`.
- **Dead Letter Queue (DLQ):** A dedicated DLQ for failed messages after retry exhaust.
- **Scheduling:** `node-cron` for cron jobs.

## 2.3. Caching & State

- **Cache/State Store:** Redis (using `ioredis` or `redis` client).
- **Usage:**
  - Online user tracking (Sets).
  - Token blacklist.
  - Conversation/message caching.

## 2.4. Real-Time Communication

- **Real-Time:** Socket.IO for WebSocket-based real-time features.

## 2.5. Authentication & Security

- **Auth:** JWT (Access & Refresh tokens) via `jsonwebtoken`.
- **Password Hashing:** `bcryptjs`.
- **Security Headers:** `helmet`.
- **Rate Limiting:** `express-rate-limit` (or similar).

## 2.6. Validation, Logging, Monitoring

- **Validation:** Joi (preferred) or express-validator.
- **Logging:** `winston` for structured, leveled logging.
- **Error Tracking:** Sentry (or an equivalent remote error tracking solution), integrated into the global error handler.

## 2.7. Search & Indexing

- **Search Engine:** Elasticsearch (or OpenSearch compatible).
- **Usage:**
  - Index message documents (or a subset).
  - Provide text search over messages (per conversation and/or global).

## 2.8. Environment Variables

Required environment variables (validated via `config/env.js`):

- **JWT_SECRET**: Secret key for JWT signing (required, min 16 chars in dev, 32 in production).
- **MONGODB_URI**: MongoDB connection string (required in production).
- **RABBITMQ_URL**: RabbitMQ connection URL (default: `amqp://localhost:5672`).
- **ELASTICSEARCH_NODE**: Elasticsearch node URL (default: `http://localhost:9200`).
- **REDIS_HOST**: Redis host (default: `localhost`).
- **REDIS_PORT**: Redis port (default: `6379`).
- **REDIS_PASSWORD**: Redis password (optional).
- **INTERNAL_API_KEY**: Internal API key for job trigger endpoints (required for `/api/internal/*` and `/jobs/*` routes).
- **LOG_LEVEL**: Logging level - `error`, `warn`, `info`, or `debug` (default: `info`).
- **CORS_ORIGIN**: CORS allowed origin (default: `*`, must be specific domain in production).
- **SENTRY_DSN**: Sentry DSN for error tracking (optional).
- **SENTRY_ENVIRONMENT**: Sentry environment (optional, defaults to `NODE_ENV`).

All environment variables are validated at startup using Joi schemas in `config/env.js`.

---

# 3. Domain & Product Context (UX & Design Constraints)

Although this case study primarily targets the backend, the system will serve a product with defined design, tone, color, and UX priorities. Accordingly:

- The client (frontend) will enforce brand color palette and visual design; your backend must:
  - Provide clear, consistent, localized error messages that can be surfaced to users.
  - Ensure API responses are predictable in shape (e.g., `{ success, data, error }`).
- **System behavior must support:**
  - Low latency for real-time messaging.
  - Clear feedback for failed or queued actions (e.g., scheduled messages, queued auto messages).
- **Backend design must not block or hinder:**
  - A polished user experience with clear loading/error states.
  - Future enhancements such as message reactions, read receipts, and typing indicators (you already implement some of these in real-time layer).
- You do not implement UI in this test, but you must structure the backend in a way that supports the UX priorities (e.g., by exposing enough information for the frontend to display status, errors, and states clearly).

---

# 4. Database Schemas (Data Layer)

Define Mongoose Schemas and Models for the following. All performance-critical fields (lookups, joins, sorting, or queries) MUST be indexed.

## 4.1. User Schema

- **Fields:**
  - `username`: String, required, unique, trim.
  - `email`: String, required, unique, indexed, lowercase, trim.
  - `password`: String, required, hashed via bcrypt.
  - `isActive`: Boolean, default `true` (Used by Planner job to determine which users are eligible for automated matching).
  - `createdAt`: Date, default `Date.now`.
  - (Optional) `updatedAt`: Date with timestamps if desired.
- **Indexes:**
  - Unique index on `email`.
  - Unique index on `username`.

## 4.2. Conversation Schema

- **Fields:**
  - `participants`: `[ObjectId]` (ref: User), indexed.
  - `lastMessageAt`: Date, used to sort conversation lists (descending), indexed.
  - `createdAt`: Date, default `Date.now`.
- **Indexes:**
  - Compound index on `participants` as needed to easily find a conversation between given users.
  - Index on `lastMessageAt`.

## 4.3. Message Schema

- **Fields:**
  - `conversationId`: ObjectId (ref: Conversation), indexed.
  - `sender`: ObjectId (ref: User).
  - `content`: String.
  - `isRead`: Boolean, default `false`.
  - `createdAt`: Date, default `Date.now`.
- **Indexes:**
  - Index on `conversationId` + `createdAt` (for pagination and time-based queries).

## 4.4. AutoMessage Schema (For Background Jobs)

- **Fields:**
  - `sender`: ObjectId (ref: User).
  - `receiver`: ObjectId (ref: User).
  - `content`: String.
  - `sendDate`: Date, indexed – scheduled execution time.
  - `isQueued`: Boolean, default `false`.
  - `isSent`: Boolean, default `false`.
  - `createdAt`: Date, default `Date.now`.
- **Indexes:**
  - Index on `sendDate` + `isQueued` (for efficient "due and not queued" queries).

## 4.5. Outbox Schema (For Eventual Consistency)

- **Fields:**
  - `eventType`: String, required, indexed (e.g., "message.created").
  - `queueName`: String, required, indexed (RabbitMQ queue name).
  - `payload`: Mixed (JSON object), required (event payload).
  - `options`: Mixed (JSON object), default `{}` (RabbitMQ publish options).
  - `status`: String, enum: `['pending', 'processing', 'completed', 'failed']`, default `'pending'`, indexed.
  - `processedAt`: Date (when event was processed).
  - `error`: String (error message if processing failed).
  - `retryCount`: Number, default `0`.
  - `createdAt`: Date, default `Date.now`.
  - `updatedAt`: Date, default `Date.now`.
- **Indexes:**
  - Compound index on `status` + `createdAt` (for efficient polling of pending events).
  - Index on `status` + `eventType`.

---

# 5. Repository Layer (Data Access)

Services MUST NOT use Mongoose models directly. All database operations go through repository classes.

## 5.1. UserRepository

- `createUser(userData)`
- `findUserByEmail(email)`
- `findUserById(id)`
- `getAllUsers({ onlyActive })` (onlyActive boolean flag to filter by isActive).
- `updateUserProfile(userId, updateData)`

## 5.2. ConversationRepository

- `createConversation(participantIds)` (Ensure conversation uniqueness rules as necessary).
- `findConversationByParticipants(participantIds)`
- `getConversationsForUser(userId, { limit, offset })`

## 5.3. MessageRepository

- `createMessage({ conversationId, senderId, content })`
- `getMessagesByConversationId(conversationId, { page, pageSize })` (Implement pagination).
- `markMessagesAsRead(conversationId, userId)` (Bulk update messages in given conversation as `isRead = true` where receiver matches user).

## 5.4. AutoMessageRepository

- `bulkCreateMessages(messages)` (Insert a batch of scheduled messages for future sending).
- `findPendingMessages(currentDate)` (Query for messages where `sendDate <= currentDate` AND `isQueued === false`).
- `markMessagesAsQueued(ids)` (Bulk update to `isQueued = true`).
- `markMessageAsSent(id)` (Update to `isSent = true`).

## 5.5. OutboxRepository

- `createOutboxEvent({ eventType, queueName, payload, options }, sessionOptions)` (Create outbox event, optionally within a transaction).
- `findPendingEvents(limit)` (Query for events where `status === 'pending'`, ordered by `createdAt`).
- `findAndLockNextPendingEvent()` (Atomically find and lock the next pending event by updating status to `'processing'` - prevents concurrent processing).
- `markAsProcessing(id)` (Update status to `'processing'`).
- `markAsCompleted(id)` (Update status to `'completed'` and set `processedAt`).
- `markAsFailed(id, errorMessage)` (Update status to `'failed'` and store error).
- `resetToPending(id)` (Reset event status back to `'pending'` - used for stuck event recovery).
- `deleteCompletedEvents(olderThanDays)` (Delete completed events older than specified days).
- **Event Emitter**: Emits `'outbox:created'` event when a new outbox event is created (for event-driven processing). Note: Events created within transactions should emit after transaction commits.

---

# 6. Search Repository & Services (Elasticsearch)

## 6.1. Search Index Design

Define an Elasticsearch index (e.g., `messages`) with fields:

- `id` (message ID)
- `conversationId`
- `senderId`
- `content` (full text)
- `createdAt`

## 6.2. SearchRepository

- `indexMessage(message)` (Called after a message is persisted to MongoDB).
- `searchMessagesByConversation(conversationId, query, { page, pageSize })`
- `searchMessagesGlobal(query, { page, pageSize, userId })` (optional: restrict to conversations user participates in).
- Ensure appropriate mappings and text analyzers for message content.

---

# 7. Service Layer (Business Logic)

The Services layer contains all business rules and orchestrations. Services are stateless and have no dependency on HTTP details (`req`, `res`).

## 7.1. AuthService

- **User Registration:**
  - Validate & sanitize input.
  - Hash passwords using bcrypt.
  - Create user via `UserRepository`.
- **Login:**
  - Validate credentials.
  - Compare hashed passwords via bcrypt.
  - Generate Access Token and Refresh Token using `jsonwebtoken`.
- **Token Refresh:**
  - Validate refresh token.
  - Check blacklist (Redis).
  - Issue new tokens.
- **Logout:**
  - Blacklist both access and refresh tokens using `RedisService`.
- **Profile Updates:**
  - Update allowed profile fields via `UserRepository`.

## 7.2. RedisService (State & Cache Management)

### 7.2.1. Online State

Use a Redis Set, e.g., `online_users`.

- `addUserOnline(userId, socketId)`: Store or associate userId with active socket(s). You may use a Set or Hash.
- `removeUserOnline(userId, socketId)`: Remove specific socket; if user has no sockets left, consider user offline.
- `checkUserOnline(userId)`: Returns boolean: whether user is in the online set.
- `getOnlineUserCount()`: Returns Set cardinality.
- `getOnlineUserList()`: Returns all members (user IDs, or user + socket mapping).

### 7.2.2. Session / Token Blacklist

- `blacklistToken(token, expiryInSeconds)`: Store token with TTL.
- `isTokenBlacklisted(token)`: Returns boolean.

### 7.2.3. Caching

- `cacheConversationData(conversationId, messages)`: Cache last N messages for quick retrieval.
- `getCachedConversationData(conversationId)`
- `clearConversationCache(conversationId)`
- Use optimized Redis structures (strings, hashes, or lists) as appropriate.

## 7.3. SocketService (Real-Time Orchestration)

- **Responsibilities:**
  - Initialize Socket.IO server with Redis adapter for horizontal scaling.
  - Implement Socket.IO middleware for JWT authentication:
    - Read token from handshake (e.g., `auth.token` or query string).
    - Support secure cookie authentication (BFF pattern) via `accessToken` cookie.
    - Verify token using `AuthService`.
    - Check token blacklist in Redis.
    - Attach authenticated user info to the socket.
  - Generate correlation ID for each socket connection for distributed tracing.
  - Register modular socket event handlers from `socket/handlers/` directory.

### 7.3.1. Socket.IO Handler Organization

Socket.IO event handlers MUST be modularized in separate files under `socket/handlers/`:

- **messageHandler.js**: Handles `send_message` and `read_message` events.
- **roomHandler.js**: Handles `join_room` event.
- **typingHandler.js**: Handles `typing` event.
- **presenceHandler.js**: Handles presence-related events.

All handlers are registered in `SocketService.js` during connection initialization.

### 7.3.2. Socket.IO Event Handlers (Listeners)

You must implement the following events by name:

- `connection`: Fired when a client connects (after middleware auth). Calls `RedisService.addUserOnline`. Generates correlation ID. Broadcasts `user_online` event to relevant listeners. Registers all modular handlers.
- `join_room`: Payload: `{ conversationId }`. Socket joins room named by `conversationId`.
- `send_message`: Payload: `{ conversationId, content }`. Persist message using `MessageService`/`MessageRepository`. Update `Conversation.lastMessageAt`. Index message in Elasticsearch via Outbox pattern (eventual consistency). Broadcast `message_received` to the corresponding room.
- `typing`: Payload: `{ conversationId, isTyping }`. Broadcast `user_typing` to others in the room.
- `read_message`: Payload: `{ conversationId }`. Mark messages as read in DB via `MessageService`. Broadcast `messages_read` event to other participants.
- `disconnect`: Calls `RedisService.removeUserOnline`. Broadcasts `user_offline` event.

### 7.3.3. Socket.IO Event Emitters (Broadcast)

Events that the server emits:

- `user_online`
- `user_offline`
- `message_received`
- `user_typing`
- `messages_read`
- `error` (for validation and error responses)

## 7.4. QueueService (RabbitMQ Wrapper)

- **Responsibilities:**
  - Provide an abstraction over RabbitMQ producers and consumers.
  - Support DLQ and retry with exponential backoff.
  - Include correlation ID tracking for distributed tracing.
  - Safe JSON parsing with immediate DLQ routing for malformed messages.
- **Methods:**
  - `publishToQueue(queueName, data, options)`: Serialize data (JSON) and publish to queue. Automatically includes correlation ID in message headers. Supports correlation ID from options for distributed tracing.
  - `consumeQueue(queueName, handler, options)`: Start consuming messages from given queue. Extracts correlation ID from message headers and passes it to handler. Includes safe JSON parsing that immediately routes malformed messages to DLQ without retrying.
  - `publishToDLQ(msg, error)`: Publish failed message to Dead Letter Queue with error details.
  - `stopConsumer(queueName)`: Stop consuming a specific queue.
  - `stopAllConsumers()`: Stop all active consumers (used for graceful shutdown).
- **Safe JSON Parsing:**
  - JSON parsing errors are caught immediately before handler execution.
  - Malformed messages are immediately sent to DLQ (not retried, as they will never succeed).
  - Original message content is preserved in DLQ even if parsing fails.
- **Retry Mechanism:**
  - Retry count tracking via message headers.
  - Exponential backoff (handled by RabbitMQ DLX/TTL or application logic).
  - If message processing fails after max retries: Publish message to DLQ. Acknowledge message from main queue to avoid infinite loops.
- **Configuration:**
  - Define main queue: `message_sending_queue`.
  - Define wait queue: `message_sending_wait_queue` (for retry with backoff).
  - Define DLQ: `message_sending_dlq`.
  - Define indexing queue: `message_indexing_queue` (for Elasticsearch indexing).
  - Queue names are defined in `utils/constants.js` as `QUEUE_NAMES`.

## 7.5. AutomatedMessagingService

Implements the "Shuffle & Match" algorithm and end-to-end automation.

### Step A (Planner – API-Triggered or Cron at 0 2 \* \* \*)

**Note**: The planner job is primarily triggered via internal API endpoint (`/api/internal/jobs/planner` or `/jobs/planner`), but cron scheduling code exists for optional use.

1.  Fetch all active users via `UserRepository.getAllUsers({ onlyActive: true })`.
2.  Shuffle the user list.
3.  Create non-repeating pairs (Sender → Receiver) for the day.
4.  Generate random message content per pair.
5.  Assign a random `sendDate` within the current day (e.g., random time between 09:00 and 21:00).
6.  Use `AutoMessageRepository.bulkCreateMessages` to persist.

### Step B (Producer Worker – cron \* \* \* \* \*, every minute)

1.  Query `AutoMessageRepository.findPendingMessages(currentDate)` to find: `sendDate <= now` AND `isQueued === false`.
2.  For each:
    - Publish `{ senderId, receiverId, content, autoMessageId }` to `message_sending_queue` via `QueueService`.
    - Call `AutoMessageRepository.markMessagesAsQueued(ids)` for processed IDs.

### Step C (Consumer Worker – always listening)

1.  Use `QueueService.consumeQueue('message_sending_queue', handler)` to listen.
2.  For each message:
    - Create a real chat message via `MessageService.createMessage` (which uses Outbox pattern for Elasticsearch indexing).
    - If receiver is online (via `RedisService.checkUserOnline(receiverId)`), emit `message_received` via `SocketService`.
    - Update auto-message record with `AutoMessageRepository.markMessageAsSent(autoMessageId)`.
    - Acknowledge message.
3.  On error:
    - Use retry/backoff.
    - Move to DLQ after max retries.

## 7.6. OutboxService (Eventual Consistency)

Implements the Outbox pattern to ensure reliable event publishing to RabbitMQ.

- **Responsibilities:**

  - Process pending outbox events and publish them to RabbitMQ.
  - Handle retries and failures.
  - Clean up completed events.
  - Reset stuck events that have been in "processing" status too long.

- **Methods:**

  - `processPendingEvents(limit, correlationId)`: Process up to `limit` pending events using atomic locking (`findAndLockNextPendingEvent`). Supports correlation ID for distributed tracing. Processes events one at a time to prevent race conditions.
  - `resetStuckEvents(timeoutInMinutes)`: Reset events that have been in "processing" status for longer than the timeout back to "pending" status. Used by the rescue job.
  - `cleanupCompletedEvents(olderThanDays)`: Delete completed events older than specified days.

- **Processing Flow:**
  1. Use `OutboxRepository.findAndLockNextPendingEvent()` to atomically lock the next pending event (prevents concurrent processing).
  2. Extract correlation ID from event options or use provided correlation ID for distributed tracing.
  3. Publish event to RabbitMQ via `QueueService.publishToQueue` with correlation ID in headers.
  4. Mark event as `'completed'` on success, or `'failed'` on error.
  5. Repeat for up to `limit` events.
  6. Event-driven processing is triggered by `'outbox:created'` events with 100ms debouncing.

## 7.7. MessageService (Updated for Outbox Pattern)

- **createMessage({ conversationId, senderId, content, correlationId })**:

  - Creates message and updates conversation within a MongoDB transaction (if supported).
  - Creates outbox event for Elasticsearch indexing (eventual consistency).
  - Uses Outbox pattern instead of direct Elasticsearch writes.
  - Supports correlation ID for distributed tracing.
  - Emits `'outbox:created'` event for immediate processing.

- **Note**: Message indexing to Elasticsearch is now asynchronous via Outbox pattern, ensuring eventual consistency and reliability.

## 7.8. SearchService (Elasticsearch Integration)

- **On message creation:** Message indexing is handled asynchronously via Outbox pattern. A consumer processes `message.created` events from the `message_indexing_queue` and calls `SearchRepository.indexMessage(message)`.
- **Searching:**
  - `searchConversationMessages(conversationId, query, options)`: Delegates to `SearchRepository` and returns paginated results.
  - `searchGlobalMessages(userId, query, options)`: Returns messages in conversations in which the user participates.

## 7.9. DebugService

Provides debugging utilities for system inspection.

- **Methods:**
  - `getOnlineUserList(cursor, count)`: Get paginated list of online users.
  - `getOnlineUserCount()`: Get count of online users.
  - `checkUserOnline(userId)`: Check if a specific user is online.

---

# 8. Controller Layer (HTTP Entry Points)

Controllers handle HTTP requests, perform validation & sanitization, invoke Services, and respond with standardized JSON.

## 8.1. AuthController

- `POST /api/auth/register`: Validate & sanitize inputs -> Call `AuthService.register`.
- `POST /api/auth/login`: Validate & sanitize inputs -> Call `AuthService.login`.
- `POST /api/auth/refresh`: Validate & sanitize token -> Call `AuthService.refresh`.
- `POST /api/auth/logout`: Protected. Blacklist tokens with `RedisService`.
- `GET /api/auth/me`: Protected. Return authenticated user’s profile.
- `PUT /api/auth/me`: Protected. Validate & sanitize profile fields -> Call `AuthService.updateProfile`.

## 8.2. UserController

- `GET /api/user/list`: Protected (admin or similar). Returns list of users (optionally filtered to active users).

## 8.3. ConversationController

- `GET /api/conversations`: Protected. Return authenticated user’s conversations, sorted by `lastMessageAt`.
- `POST /api/conversations`: Protected. Payload: `{ userId }` to start a new conversation. Create or reuse existing conversation between authenticated user and `userId`.
- `GET /api/conversations/:id/messages`: Protected. Return paginated message history for given conversation.
- `GET /api/conversations/:id/messages/search`: Protected. Query parameter: `q` (search term), plus pagination. Use `SearchService` to return matching messages within the conversation.

## 8.4. MessageSearchController (Global Search, optional)

- `GET /api/messages/search`: Protected. Query parameter: `q`. Optionally filter by conversation or date. Use `SearchService` to search messages in user’s accessible conversations.

## 8.5. Debug/AdminController

- `GET /api/debug/online-users`: Returns list of online users using `DebugService.getOnlineUserList`.
- `GET /api/debug/online-count`: Returns count of online users using `DebugService.getOnlineUserCount`.
- `GET /api/debug/online-status/:userId`: Returns `{ userId, online: boolean }` using `DebugService.checkUserOnline`.
  _(These endpoints help verify the online user tracking subsystem.)_

## 8.6. JobController (Internal API)

- `POST /api/internal/jobs/planner`: Protected by internal API key. Triggers the planner job immediately.
- `POST /jobs/planner`: Alternative root-level route, also protected by internal API key.

**Authentication**: Requires `x-internal-api-key` header matching `INTERNAL_API_KEY` environment variable.

---

# 9. Cross-Cutting Concerns

## 9.1. Validation & Sanitization

- Every route must validate and sanitize all inputs.
- Use **Joi schemas** or **express-validator**:
  - Required fields, types, min/max lengths.
  - Trimming & escaping harmful content.
  - Reject or normalize malformed data.

## 9.2. Rate Limiting

- Apply rate limiting middleware especially on:
  - `POST /api/auth/register`
  - `POST /api/auth/login`
  - `POST /api/auth/refresh`
- Configure reasonable limits (e.g., X requests per minute per IP).

## 9.3. Security Headers

- Use `helmet` middleware globally.
- Ensure at least: Standard secure headers are set (HSTS, noSniff, XSS protection where applicable).

## 9.4. Logging & Monitoring

- Use `winston` for:
  - HTTP access logs (minimal).
  - Application logs (info/warn/error/debug levels, configurable via `LOG_LEVEL` environment variable).
  - Structured logging with correlation ID support.
  - JSON format for file transports and production console, colorized format for development console.
- Implement correlation ID middleware:
  - Extract `X-Correlation-ID` header from requests or generate new one (UUID v4).
  - Attach correlation ID to request object and response headers.
  - Use `logger.withCorrelationId(correlationId)` for contextual logging.
- Integrate **Sentry** (or equivalent):
  - In the centralized error handler, forward unhandled errors and stack traces to Sentry.
  - Tag logs with correlation IDs for distributed tracing.
  - Sentry integration is optional (configured via `SENTRY_DSN` environment variable).

## 9.5. Centralized Error Handling

- Implement a global error handling middleware that:
  - Normalizes error responses to a consistent structure.
  - Logs errors via `winston` and Sentry.
  - Uses proper HTTP status codes (400, 401, 403, 404, 500, etc.).

---

# 10. Development Stages (Strict Order)

Follow this implementation order.

## Stage 1: Project Setup & Infrastructure

1.  Initialize Node.js project.
2.  Install all listed dependencies (Express, Mongoose, Redis client, amqplib, Socket.IO, Joi/express-validator, winston, helmet, express-rate-limit, jsonwebtoken, bcryptjs, node-cron, Elasticsearch client, Sentry SDK, @socket.io/redis-adapter, @asyncapi/cli, @asyncapi/generator, etc.).
3.  Create:
    - `server.js` (or `app.js`) as entry point.
    - Global middlewares for: JSON parsing, Helmet security headers, Rate limiting, Correlation ID tracking, Validation error handling, Centralized error handling middleware, Winston logger configuration.
    - Sentry (or equivalent) initialization (optional, configured via `SENTRY_DSN`).
    - `asyncHandler` utility for async route handlers.
    - `utils/constants.js` for configuration constants (QUEUE_NAMES, OUTBOX_CONFIG, REDIS_KEYS, etc.).
4.  Create connection modules for: MongoDB, Redis, RabbitMQ, Elasticsearch.
5.  Create `config/env.js` for environment variable validation using Joi.
6.  Implement `QueueService` with DLQ, safe JSON parsing, and correlation ID tracking.
7.  Create `asyncapi.yaml` specification file for Socket.IO events.

## Stage 2: Authentication & User Core

1.  Implement User model and `UserRepository`.
2.  Implement `RedisService` for: Token blacklisting, Basic online state methods.
3.  Implement `AuthService`: Register, Login, Refresh, Logout, Profile update.
4.  Implement JWT authentication middleware: Extract token, Verify token, Check Redis blacklist, Attach user info to `req.user`.
5.  Implement internal API authentication middleware for job endpoints.
6.  Implement `AuthController` routes using `asyncHandler`.
7.  Implement `UserController` with `/api/user/list` using `asyncHandler`.
8.  Apply validation & sanitization for all routes.

## Stage 3: Real-Time Chat Implementation

1.  Implement Conversation and Message models & Repositories.
2.  Implement `SocketService` with:
    - JWT auth middleware for socket connections (support auth header, query, and secure cookies).
    - Redis adapter for horizontal scaling.
    - Correlation ID generation for socket connections.
    - Modular handlers in `socket/handlers/` directory:
      - `messageHandler.js`: `send_message`, `read_message`
      - `roomHandler.js`: `join_room`
      - `typingHandler.js`: `typing`
      - `presenceHandler.js`: presence events
    - Emits for: `user_online`, `user_offline`, `message_received`, `user_typing`, `messages_read`, `error`.
3.  Implement `ConversationController` routes using `asyncHandler` utility.
4.  Verify end-to-end flow: Login → List conversations → Join room → Send message → Receive message → Mark as read.

## Stage 4: Background Automation System ("Shuffle & Match")

Implement the automated flow using `node-cron` and internal API endpoints.

1.  **Step A (The Planner):**
    - Implement API endpoint for manual triggering (`/api/internal/jobs/planner`).
    - Optional: Cron 02:00 AM. Shuffle/Pair users. Insert to AutoMessage.
    - Protect endpoints with internal API key authentication.
2.  **Step B (The Producer Worker):** Cron Every Minute. Check `sendDate`. Publish to RabbitMQ.
3.  **Step C (The Consumer Worker):** Always Listening. Consume queue. Create Message (using Outbox pattern). Emit Socket event. Update AutoMessage.
4.  **Step D (Outbox Poller):**
    - Event-driven processing with 100ms debouncing (triggered by `'outbox:created'` events).
    - Cron fallback every 5 seconds for reliability.
    - Process pending outbox events using atomic locking (`findAndLockNextPendingEvent`) to prevent race conditions.
    - Processes up to 50 events per cycle (configurable via `OUTBOX_CONFIG.BATCH_SIZE` in `utils/constants.js`).
    - Rescue job runs every 5 minutes to reset stuck events (events in "processing" status for more than 10 minutes).
5.  **Step E (Outbox Cleanup):** Cron Daily at 03:00 AM. Remove completed outbox events older than 7 days.

## Stage 5: Search Integration & Outbox Pattern

1.  Implement `SearchRepository` and `SearchService`.
2.  Implement `OutboxRepository` and `OutboxService`.
3.  Update `MessageService` to use Outbox pattern for Elasticsearch indexing (eventual consistency).
4.  Implement outbox poller job for processing pending events.
5.  Implement outbox cleanup job for removing old completed events.
6.  Update consumer to handle `message_indexing_queue` for Elasticsearch indexing.
7.  Implement search endpoints.

## Stage 6: Finalization & Documentation

1.  Add a comprehensive `README.md`.
2.  Add **Swagger/OpenAPI** documentation.
3.  Add **AsyncAPI** specification for Socket.IO events.
4.  Implement correlation ID middleware for distributed tracing.
5.  Implement `asyncHandler` utility for async route handlers.
6.  Modularize Socket.IO handlers into separate files.
7.  Implement internal API routes for job triggering.
8.  Add utility scripts (e.g., reset local services).
9.  Generate TypeScript types from AsyncAPI specification.
10. Ensure all indexes, validation, rate limiting, and Sentry integration are working.
