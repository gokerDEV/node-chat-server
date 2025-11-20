const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Real-Time Messaging Backend API',
      version: '1.0.0',
      description: 'Production-grade real-time messaging backend system with WebSocket support, automated messaging, and Elasticsearch search',
      contact: {
        name: 'API Support',
      },
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 3000}`,
        description: 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'User ID',
            },
            username: {
              type: 'string',
              description: 'Username',
            },
            email: {
              type: 'string',
              format: 'email',
              description: 'User email',
            },
            isActive: {
              type: 'boolean',
              description: 'Whether user is active',
            },
            messageSettings: {
              type: 'object',
              description: 'User-defined message settings',
              properties: {
                classNames: {
                  type: 'string',
                  description: 'Custom CSS class names for styling messages',
                },
              },
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        Conversation: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Conversation ID',
            },
            participants: {
              type: 'array',
              items: {
                type: 'string',
              },
              description: 'Array of participant user IDs',
            },
            lastMessageAt: {
              type: 'string',
              format: 'date-time',
              nullable: true,
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
            unreadCount: {
              type: 'integer',
              description: 'Number of unread messages in this conversation',
            },
          },
        },
        Message: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Message ID',
            },
            conversationId: {
              type: 'string',
              description: 'Conversation ID',
            },
            senderId: {
              type: 'string',
              description: 'Sender user ID',
            },
            content: {
              type: 'string',
              description: 'Message content',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            score: {
              type: 'number',
              description: 'Elasticsearch relevance score (optional, only in search results)',
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            error: {
              type: 'object',
              properties: {
                message: {
                  type: 'string',
                },
              },
            },
          },
        },
        SuccessResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            data: {
              type: 'object',
            },
          },
        },
        LoginResponse: {
          type: 'object',
          properties: {
            user: {
              $ref: '#/components/schemas/User',
            },
            accessToken: {
              type: 'string',
              description: 'JWT access token',
            },
            refreshToken: {
              type: 'string',
              description: 'JWT refresh token',
            },
          },
        },
        RefreshTokenResponse: {
          type: 'object',
          properties: {
            accessToken: {
              type: 'string',
              description: 'New JWT access token',
            },
            refreshToken: {
              type: 'string',
              description: 'New JWT refresh token',
            },
          },
        },
        PaginationInfo: {
          type: 'object',
          properties: {
            nextCursor: {
              type: 'string',
              nullable: true,
              description: 'Cursor for next page (message ID). Null if no more results',
            },
            hasMore: {
              type: 'boolean',
              description: 'Whether there are more results available',
            },
          },
        },
        PaginatedMessages: {
          type: 'object',
          properties: {
            messages: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Message',
              },
            },
            users: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/User',
              },
              description: 'User objects for message senders',
            },
            pagination: {
              $ref: '#/components/schemas/PaginationInfo',
            },
          },
        },
        SearchResult: {
          type: 'object',
          properties: {
            messages: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Message',
              },
            },
            users: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/User',
              },
              description: 'User objects for message senders',
            },
            pagination: {
              $ref: '#/components/schemas/PaginationInfo',
            },
          },
        },
        OnlineUsersResponse: {
          type: 'object',
          properties: {
            users: {
              type: 'array',
              items: {
                type: 'string',
                description: 'User ID',
              },
            },
          },
        },
        OnlineCountResponse: {
          type: 'object',
          properties: {
            count: {
              type: 'integer',
              description: 'Number of online users',
            },
          },
        },
        OnlineStatusResponse: {
          type: 'object',
          properties: {
            userId: {
              type: 'string',
              description: 'User ID',
            },
            online: {
              type: 'boolean',
              description: 'Whether user is online',
            },
          },
        },
      },
    },
  },
  apis: ['./routes/*.js', './controllers/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;

