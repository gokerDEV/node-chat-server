import { check, sleep } from 'k6';
import http from 'k6/http';
import { Rate } from 'k6/metrics';

// Custom metrics for error tracking
export const errorRate = new Rate('errors');

export const options = {
  stages: [
    { duration: '30s', target: 50 },  // Ramp up to 50 users over 30 seconds
    { duration: '1m', target: 50 },   // Sustain 50 users for 1 minute
    { duration: '30s', target: 0 },   // Ramp down to 0 users over 30 seconds
  ],
  thresholds: {
    errors: ['rate<0.01'], // Error rate should be less than 1%
    http_req_duration: ['p(95)<500', 'p(99)<1000'], // 95th percentile < 500ms, 99th < 1000ms
    http_req_failed: ['rate<0.01'], // Failed request rate < 1%
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/api';
const TEST_USER_EMAIL = __ENV.TEST_USER_EMAIL || 'test@example.com';
const TEST_USER_PASSWORD = __ENV.TEST_USER_PASSWORD || 'testpassword123';
const TEST_CONVERSATION_ID = __ENV.TEST_CONVERSATION_ID || '';

export default function () {
  // Scenario 1: User Login (Authentication Load Test)
  const loginPayload = JSON.stringify({
    email: TEST_USER_EMAIL,
    password: TEST_USER_PASSWORD,
  });

  const loginParams = {
    headers: {
      'Content-Type': 'application/json',
    },
  };

  const loginRes = http.post(`${BASE_URL}/auth/login`, loginPayload, loginParams);

  const loginSuccess = check(loginRes, {
    'Login status is 200': (r) => r.status === 200,
    'Login response has accessToken': (r) => {
      try {
        const body = r.json();
        return body.success === true && body.data && body.data.accessToken !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Login response has refreshToken': (r) => {
      try {
        const body = r.json();
        return body.success === true && body.data && body.data.refreshToken !== undefined;
      } catch (e) {
        return false;
      }
    },
  });

  if (!loginSuccess) {
    errorRate.add(1);
    return; // If login fails, stop this iteration
  }

  let accessToken;
  try {
    const loginBody = loginRes.json();
    accessToken = loginBody.data.accessToken;
  } catch (e) {
    errorRate.add(1);
    return;
  }

  const authHeaders = {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  };

  // Scenario 2: Get Conversations List (Database Query Performance)
  const conversationsRes = http.get(`${BASE_URL}/conversations?limit=20`, authHeaders);

  check(conversationsRes, {
    'Conversations status is 200': (r) => r.status === 200,
    'Conversations response is valid': (r) => {
      try {
        const body = r.json();
        return body.success === true && Array.isArray(body.data.conversations);
      } catch (e) {
        return false;
      }
    },
  });

  // Extract conversation ID if available
  let conversationId = TEST_CONVERSATION_ID;
  if (!conversationId) {
    try {
      const convBody = conversationsRes.json();
      if (convBody.data && convBody.data.conversations && convBody.data.conversations.length > 0) {
        conversationId = convBody.data.conversations[0].id || convBody.data.conversations[0]._id;
      }
    } catch (e) {
      // If we can't extract conversation ID, we'll skip message retrieval test
    }
  }

  // Scenario 3: Get Messages (Cursor-based Pagination Performance)
  if (conversationId) {
    const messagesRes = http.get(
      `${BASE_URL}/conversations/${conversationId}/messages?limit=20`,
      authHeaders
    );

    check(messagesRes, {
      'Messages status is 200 or 403 or 404': (r) => [200, 403, 404].includes(r.status),
      'Messages response is valid (if 200)': (r) => {
        if (r.status !== 200) return true; // Skip validation for 403/404
        try {
          const body = r.json();
          return body.success === true && body.data !== undefined;
        } catch (e) {
          return false;
        }
      },
    });
  }

  // Scenario 4: Message Search (Elasticsearch Query Performance)
  const searchRes = http.get(
    `${BASE_URL}/messages/search?q=test&limit=20`,
    authHeaders
  );

  check(searchRes, {
    'Search status is 200': (r) => r.status === 200,
    'Search response is valid': (r) => {
      try {
        const body = r.json();
        return body.success === true && body.data !== undefined;
      } catch (e) {
        return false;
      }
    },
  });

  // Realistic user think time
  sleep(1);
}


