import swaggerJsdoc from 'swagger-jsdoc';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'E-Challan Assistant API',
      version: '1.0.0',
      description: 'API documentation for the E-Challan Assistant - A mobile-first web application for Pakistan\'s traffic system with AI-powered chatbot capabilities.',
      contact: {
        name: 'E-Challan Assistant Support',
        url: 'https://example.com/support',
        email: 'support@example.com',
      },
    },
    servers: [
      {
        url: 'http://localhost:5000',
        description: 'Development server',
      },
    ],
    components: {
      schemas: {
        Challan: {
          type: 'object',
          properties: {
            id: {
              type: 'integer',
              description: 'Unique identifier for the challan',
              example: 1,
            },
            vehicleNumber: {
              type: 'string',
              description: 'Vehicle registration number',
              example: 'ABC-123',
            },
            challanNo: {
              type: 'string',
              description: 'Unique challan number',
              example: 'CH-2024-001234',
            },
            penalty: {
              type: 'integer',
              description: 'Penalty amount in PKR',
              example: 1500,
            },
            dueDate: {
              type: 'string',
              description: 'Payment due date',
              example: '2024-07-15',
            },
            offenseTime: {
              type: 'string',
              description: 'Date and time of the offense',
              example: '2024-06-15 14:30:00',
            },
            violationType: {
              type: 'string',
              description: 'Type of traffic violation',
              example: 'Over Speeding',
            },
            placeOfViolation: {
              type: 'string',
              description: 'Location where violation occurred',
              example: 'MM Alam Road, Lahore',
            },
            owner: {
              type: 'string',
              description: 'Vehicle owner name',
              example: 'Muhammad Ahmed',
            },
            make: {
              type: 'string',
              description: 'Vehicle make/brand',
              example: 'Honda',
            },
            year: {
              type: 'string',
              description: 'Vehicle manufacturing year',
              example: '2020',
            },
            paid: {
              type: 'boolean',
              description: 'Payment status',
              example: false,
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
              description: 'Challan creation timestamp',
              example: '2024-06-15T14:30:00Z',
            },
          },
        },
        ChallanStats: {
          type: 'object',
          properties: {
            total: {
              type: 'integer',
              description: 'Total number of challans',
              example: 245,
            },
            paid: {
              type: 'integer',
              description: 'Number of paid challans',
              example: 120,
            },
            unpaid: {
              type: 'integer',
              description: 'Number of unpaid challans',
              example: 125,
            },
            totalPenalty: {
              type: 'number',
              description: 'Total penalty amount in PKR',
              example: 367500,
            },
            paidPenalty: {
              type: 'number',
              description: 'Total paid penalty amount in PKR',
              example: 180000,
            },
            violationTypes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    description: 'Violation type',
                    example: 'Over Speeding',
                  },
                  count: {
                    type: 'integer',
                    description: 'Number of violations of this type',
                    example: 45,
                  },
                  avgPenalty: {
                    type: 'number',
                    description: 'Average penalty for this violation type',
                    example: 1800.5,
                  },
                },
              },
            },
            topLocations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  location: {
                    type: 'string',
                    description: 'Violation location',
                    example: 'MM Alam Road, Lahore',
                  },
                  count: {
                    type: 'integer',
                    description: 'Number of violations at this location',
                    example: 23,
                  },
                },
              },
            },
          },
        },
        ChatMessage: {
          type: 'object',
          properties: {
            message: {
              type: 'string',
              description: 'User message to the AI assistant',
              example: 'Check challan for vehicle ABC-123',
            },
            history: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  role: {
                    type: 'string',
                    enum: ['user', 'assistant'],
                    description: 'Message sender role',
                  },
                  parts: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        text: {
                          type: 'string',
                          description: 'Message content',
                        },
                      },
                    },
                  },
                },
              },
              description: 'Chat history for context',
            },
          },
          required: ['message'],
        },
        SystemPrompt: {
          type: 'object',
          properties: {
            systemPrompt: {
              type: 'string',
              description: 'AI system prompt for chat responses',
              example: 'You are a helpful assistant for Pakistan traffic e-challan system...',
            },
          },
        },
        PaginatedChallans: {
          type: 'object',
          properties: {
            data: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Challan',
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: {
                  type: 'integer',
                  description: 'Current page number',
                  example: 1,
                },
                limit: {
                  type: 'integer',
                  description: 'Number of items per page',
                  example: 20,
                },
                total: {
                  type: 'integer',
                  description: 'Total number of items',
                  example: 245,
                },
                totalPages: {
                  type: 'integer',
                  description: 'Total number of pages',
                  example: 13,
                },
              },
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Error message',
              example: 'Internal server error',
            },
          },
        },
      },
    },
    paths: {
      '/api/chat': {
        post: {
          tags: ['Chat'],
          summary: 'Send message to AI assistant',
          description: 'Send a message to the AI-powered chatbot for e-challan inquiries. Supports streaming responses and can detect vehicle numbers, CNIC numbers, and challan numbers for automatic lookup.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ChatMessage',
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Streaming chat response',
              content: {
                'text/event-stream': {
                  schema: {
                    type: 'string',
                    description: 'Server-sent events stream with AI response chunks',
                  },
                },
              },
            },
            '400': {
              description: 'Bad request - message is required',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
            '500': {
              description: 'Internal server error',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
      },
      '/api/prompt': {
        get: {
          tags: ['Admin'],
          summary: 'Get current system prompt',
          description: 'Retrieve the current AI system prompt used for chat responses.',
          responses: {
            '200': {
              description: 'Current system prompt',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/SystemPrompt',
                  },
                },
              },
            },
            '500': {
              description: 'Failed to get system prompt',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ['Admin'],
          summary: 'Update system prompt',
          description: 'Update the AI system prompt used for chat responses.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/SystemPrompt',
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'System prompt updated successfully',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      success: {
                        type: 'boolean',
                        example: true,
                      },
                      message: {
                        type: 'string',
                        example: 'System prompt updated successfully',
                      },
                    },
                  },
                },
              },
            },
            '400': {
              description: 'Valid system prompt is required',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
            '500': {
              description: 'Failed to save system prompt',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
      },
      '/api/challans': {
        get: {
          tags: ['Challans'],
          summary: 'Get all challans with pagination',
          description: 'Retrieve a paginated list of all e-challans with optional search functionality.',
          parameters: [
            {
              name: 'page',
              in: 'query',
              description: 'Page number (default: 1)',
              required: false,
              schema: {
                type: 'integer',
                minimum: 1,
                default: 1,
              },
            },
            {
              name: 'limit',
              in: 'query',
              description: 'Number of items per page (default: 20)',
              required: false,
              schema: {
                type: 'integer',
                minimum: 1,
                maximum: 100,
                default: 20,
              },
            },
            {
              name: 'search',
              in: 'query',
              description: 'Search term for vehicle number, owner name, or violation type',
              required: false,
              schema: {
                type: 'string',
              },
            },
          ],
          responses: {
            '200': {
              description: 'List of challans with pagination info',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/PaginatedChallans',
                  },
                },
              },
            },
            '500': {
              description: 'Internal server error',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
      },
      '/api/challans/stats': {
        get: {
          tags: ['Challans'],
          summary: 'Get challan statistics',
          description: 'Retrieve comprehensive statistics about e-challans including payment status, violation types, and top locations.',
          responses: {
            '200': {
              description: 'Challan statistics',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/ChallanStats',
                  },
                },
              },
            },
            '500': {
              description: 'Internal server error',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
      },
      '/api/challans/{vehicleNumber}': {
        get: {
          tags: ['Challans'],
          summary: 'Get challan by vehicle number',
          description: 'Retrieve a specific e-challan using the vehicle registration number.',
          parameters: [
            {
              name: 'vehicleNumber',
              in: 'path',
              description: 'Vehicle registration number (e.g., ABC-123)',
              required: true,
              schema: {
                type: 'string',
              },
            },
          ],
          responses: {
            '200': {
              description: 'Challan details',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Challan',
                  },
                },
              },
            },
            '404': {
              description: 'Challan not found',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
            '500': {
              description: 'Internal server error',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
      },
      '/api/challans/{vehicleNumber}/payment': {
        patch: {
          tags: ['Challans'],
          summary: 'Update challan payment status',
          description: 'Update the payment status of a specific e-challan.',
          parameters: [
            {
              name: 'vehicleNumber',
              in: 'path',
              description: 'Vehicle registration number (e.g., ABC-123)',
              required: true,
              schema: {
                type: 'string',
              },
            },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    paid: {
                      type: 'boolean',
                      description: 'Payment status',
                      example: true,
                    },
                  },
                  required: ['paid'],
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Payment status updated successfully',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      message: {
                        type: 'string',
                        example: 'Payment status updated',
                      },
                      challan: {
                        $ref: '#/components/schemas/Challan',
                      },
                    },
                  },
                },
              },
            },
            '404': {
              description: 'Challan not found',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
            '500': {
              description: 'Internal server error',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Error',
                  },
                },
              },
            },
          },
        },
      },
    },
    tags: [
      {
        name: 'Chat',
        description: 'AI-powered chat endpoints for e-challan inquiries',
      },
      {
        name: 'Admin',
        description: 'Administrative endpoints for system management',
      },
      {
        name: 'Challans',
        description: 'E-challan data management endpoints',
      },
    ],
  },
  apis: [], // We define everything in the definition above
};

export const specs = swaggerJsdoc(options);