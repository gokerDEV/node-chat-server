# Performance Testing Implementation Plan

## Overview

This plan outlines a comprehensive performance testing strategy for the real-time messaging backend system. The plan covers HTTP REST API testing, WebSocket (Socket.IO) testing, application profiling, and infrastructure monitoring.

## Objectives

1. Measure HTTP API performance under load (authentication, conversations, messages)
2. Test WebSocket connection handling and real-time message throughput
3. Identify performance bottlenecks using profiling tools
4. Monitor infrastructure components (MongoDB, Redis, RabbitMQ, Elasticsearch)
5. Establish performance baselines and thresholds

## Prerequisites

### Tools Installation

Install the following tools globally or as dev dependencies:

```bash
# Artillery (WebSocket testing)
npm install -g artillery

# k6 (HTTP API testing)
# macOS: brew install k6
# Linux: See https://k6.io/docs/getting-started/installation/
# Windows: choco install k6

# Clinic.js (Profiling)
npm install -g clinic
```

### Test Data Preparation

Before running tests, ensure:

- Test users exist in MongoDB (for authentication tests)
- Test conversations exist with valid IDs
- MongoDB, Redis, RabbitMQ, and Elasticsearch are running
- Environment variables are configured (`.env` file)

## Test Structure

The following directory structure has been created:

```
tests/
  performance/
    k6-api-test.js
    artillery-socket-test.yaml
    socket-auth-helper.js
    test-data/
      users.json
      conversations.json
```

## Phase 1: HTTP API Load Testing (k6)

### Test File: `tests/performance/k6-api-test.js`

**Scenarios to Test:**

1. **Authentication Load Test**

   - Endpoint: `POST /api/auth/login`
   - Measure: Response time, success rate, token generation performance
   - Load pattern: Ramp up to 50 concurrent users over 30s, sustain for 1m, ramp down

2. **Conversations List Test**

   - Endpoint: `GET /api/conversations?limit=20`
   - Measure: Database query performance, pagination efficiency
   - Requires: Valid JWT token from login

3. **Messages Retrieval Test**

   - Endpoint: `GET /api/conversations/:id/messages?limit=20`
   - Measure: Cursor-based pagination performance, message loading speed
   - Requires: Valid conversation ID and JWT token

4. **Message Search Test**

   - Endpoint: `GET /api/messages/search?q=test`
   - Measure: Elasticsearch query performance, search result accuracy
   - Requires: Valid JWT token

**Key Metrics:**

- Error rate < 1%
- 95th percentile response time < 500ms
- 99th percentile response time < 1000ms
- Request rate (requests per second)

**Running the Test:**

```bash
# Set environment variables
export BASE_URL=http://localhost:3000/api
export TEST_USER_EMAIL=test@example.com
export TEST_USER_PASSWORD=testpassword123
export TEST_CONVERSATION_ID=<conversation-id>

# Run the test
k6 run tests/performance/k6-api-test.js
```

## Phase 2: WebSocket Load Testing (Artillery)

### Test File: `tests/performance/artillery-socket-test.yaml`

**Scenarios to Test:**

1. **Connection Storm**

   - Rapid connection/disconnection cycles
   - Measure: Connection establishment time, authentication overhead

2. **Room Joining**

   - Event: `join_room`
   - Measure: Room join latency, Redis adapter performance

3. **Message Sending**

   - Event: `send_message`
   - Measure: End-to-end message delivery time, RabbitMQ queue processing
   - Flow: Send message → Persist to MongoDB → Queue event → Index in Elasticsearch

4. **Typing Indicators**

   - Event: `typing`
   - Measure: Broadcast latency, Redis pub/sub performance

5. **Read Receipts**

   - Event: `read_message`
   - Measure: Database update performance, broadcast efficiency

**Load Pattern:**

- Warm-up: 5 connections/second for 60s
- Load: 20 connections/second for 120s
- Peak: 50 connections/second for 30s

**Helper File: `tests/performance/socket-auth-helper.js`**

- Generate JWT tokens for Socket.IO authentication
- Use same JWT_SECRET as application

**Running the Test:**

```bash
# Set environment variables
export JWT_SECRET=<your-jwt-secret>
export TEST_CONVERSATION_ID=<conversation-id>

# Run the test
artillery run tests/performance/artillery-socket-test.yaml
```

## Phase 3: Application Profiling (Clinic.js)

### CPU Profiling

```bash
clinic flame -- node server.js
```

**What to Monitor:**

- CPU-intensive operations (bcrypt, JSON parsing, message processing)
- Event loop blocking operations
- Memory allocation patterns

### Event Loop Monitoring

```bash
clinic doctor -- node server.js
```

**What to Monitor:**

- Event loop delay (should be < 10ms)
- I/O wait times
- Blocking operations

**During Profiling:**

1. Start server with Clinic.js
2. Run k6 or Artillery tests in separate terminal
3. Stop server (Ctrl+C) to generate report
4. Analyze HTML report for bottlenecks

## Phase 4: Infrastructure Monitoring

### MongoDB Monitoring

**Commands to Run During Tests:**

```bash
# Monitor slow operations (>100ms)
db.currentOp({ "active": true, "secs_running": { "$gt": 0.1 } })

# Check for collection scans
db.conversations.find({}).explain("executionStats")

# Monitor connection count
db.serverStatus().connections

# Check index usage
db.messages.getIndexes()
```

**Key Metrics:**

- Query execution time
- Index usage (avoid COLLSCAN)
- Connection pool utilization
- Write/read operation counts

### Redis Monitoring

**Commands to Run During Tests:**

```bash
# Monitor operations per second
redis-cli INFO stats | grep instantaneous_ops_per_sec

# Monitor memory usage
redis-cli INFO memory

# Monitor connected clients
redis-cli INFO clients

# Monitor Socket.IO adapter performance
redis-cli MONITOR
# (Use sparingly - impacts performance)
```

**Key Metrics:**

- Operations per second
- Memory usage
- Connected clients
- Cache hit/miss ratios

### RabbitMQ Monitoring

**Access Management UI:**

- URL: `http://localhost:15672` (default credentials: guest/guest)

**What to Monitor:**

- Queue depth (message backlog)
- Unacknowledged messages
- Message publishing rate
- Consumer processing rate
- Connection count

**Key Metrics:**

- Queue length should not grow unbounded
- Consumer lag (messages waiting for processing)
- Message acknowledgment rate

### Elasticsearch Monitoring

**API Endpoints:**

```bash
# Cluster health
curl http://localhost:9200/_cluster/health

# Index statistics
curl http://localhost:9200/messages/_stats

# Search performance
curl -X POST "http://localhost:9200/messages/_search?pretty" \
  -H 'Content-Type: application/json' \
  -d '{"query": {"match": {"content": "test"}}}'
```

**Key Metrics:**

- Indexing rate
- Search query latency
- Index size
- Cluster health status

## Phase 5: Test Execution Workflow

### Pre-Test Checklist

1. [ ] All services running (MongoDB, Redis, RabbitMQ, Elasticsearch)
2. [ ] Test users created in database
3. [ ] Test conversations created
4. [ ] Environment variables configured
5. [ ] Server started and healthy (`GET /health`)

### Test Execution Order

1. **Baseline Test**: Run single-user scenarios to establish baseline
2. **HTTP API Test**: Execute k6 tests
3. **WebSocket Test**: Execute Artillery tests
4. **Profiling Test**: Run Clinic.js with load tests
5. **Infrastructure Monitoring**: Monitor all components during tests

### Post-Test Analysis

1. Collect all metrics and logs
2. Identify bottlenecks (CPU, memory, I/O, database)
3. Compare against thresholds
4. Document findings
5. Create performance report

## Success Criteria

### HTTP API

- Error rate: < 1%
- 95th percentile latency: < 500ms
- 99th percentile latency: < 1000ms
- Throughput: > 100 requests/second

### WebSocket

- Connection establishment: < 200ms
- Message delivery latency: < 100ms
- Support: > 1000 concurrent connections
- Message throughput: > 50 messages/second per connection

### Infrastructure

- MongoDB: No queries > 500ms
- Redis: Operations < 1ms
- RabbitMQ: Queue depth < 1000 messages
- Elasticsearch: Search queries < 200ms

## Test Data Requirements

### Users

- Minimum 10 test users with known credentials
- Users should have existing conversations
- Test user data is available in `tests/performance/test-data/users.json`

### Conversations

- Minimum 5 test conversations
- Each conversation should have 20+ messages
- Conversations should be shared between test users
- Test conversation data is available in `tests/performance/test-data/conversations.json`

### Messages

- Pre-populate conversations with test messages
- Include various message lengths (short, medium, long)
- Include messages with different timestamps

## Continuous Monitoring

### Production Monitoring Recommendations

1. **Application Performance Monitoring (APM)**

   - Integrate with Sentry (already configured)
   - Monitor error rates and performance

2. **Infrastructure Metrics**

   - Set up Prometheus/Grafana for infrastructure metrics
   - Alert on threshold breaches

3. **Log Aggregation**

   - Centralize logs for analysis
   - Monitor error patterns

## Files Created

1. `tests/performance/k6-api-test.js` - HTTP API load test script
2. `tests/performance/artillery-socket-test.yaml` - WebSocket load test configuration
3. `tests/performance/socket-auth-helper.js` - JWT token generator for Artillery
4. `tests/performance/test-data/users.json` - Test user credentials
5. `tests/performance/test-data/conversations.json` - Test conversation IDs

## Notes

- All tests should be run against a dedicated test environment
- Never run performance tests against production
- Ensure test data is isolated from production data
- Monitor resource usage during tests (CPU, memory, disk I/O)
- Document any performance issues found and their resolutions

## Quick Start Guide

### 1. Install Tools

```bash
npm install -g artillery clinic
brew install k6  # macOS, or use appropriate installer for your OS
```

### 2. Prepare Test Data

Create test users in MongoDB:

```bash
# Use the test user data from tests/performance/test-data/users.json
# Register users via API or directly in MongoDB
```

### 3. Run HTTP API Tests

```bash
export BASE_URL=http://localhost:3000/api
export TEST_USER_EMAIL=test1@example.com
export TEST_USER_PASSWORD=testpassword123
k6 run tests/performance/k6-api-test.js
```

### 4. Run WebSocket Tests

```bash
export JWT_SECRET=<your-jwt-secret-from-env>
export TEST_CONVERSATION_ID=<valid-conversation-id>
artillery run tests/performance/artillery-socket-test.yaml
```

### 5. Profile Application

```bash
# Terminal 1: Start server with profiling
clinic doctor -- node server.js

# Terminal 2: Run load tests
k6 run tests/performance/k6-api-test.js

# Terminal 1: Stop server (Ctrl+C) to generate report
```

## Troubleshooting

### Common Issues

1. **JWT_SECRET not found**: Ensure `.env` file has JWT_SECRET set, or export it before running Artillery tests
2. **Connection refused**: Verify all services (MongoDB, Redis, RabbitMQ, Elasticsearch) are running
3. **Authentication failures**: Ensure test users exist in database with correct credentials
4. **Invalid conversation ID**: Use a valid conversation ID from your test database

### Getting Help

- Check server logs for detailed error messages
- Verify environment variables are set correctly
- Ensure test data is properly seeded in the database
- Review infrastructure component logs (MongoDB, Redis, RabbitMQ, Elasticsearch)

