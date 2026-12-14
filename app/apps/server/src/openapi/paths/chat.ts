/**
 * The chat between the worship team and the control room: one rolling
 * conversation on the church computer, kept 30 days (never synced).
 */
const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Chat']

const errors = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { description: 'Missing permission: chat.use' },
}

const message = {
  type: 'object',
  properties: {
    id: { type: 'integer', example: 42 },
    senderId: {
      type: 'integer',
      nullable: true,
      description: 'The sender’s user id; null for this computer’s own app',
    },
    senderName: {
      type: 'string',
      description:
        'The sender’s name when sent; empty for this computer’s own app',
    },
    text: { type: 'string', maxLength: 500, description: 'Plain text' },
    createdAt: { type: 'integer', description: 'Unix time, ms' },
  },
}

export const chatPaths = {
  '/api/chat/messages': {
    get: {
      tags,
      summary: 'List the messages',
      description:
        'The messages of the last 30 days after `after` (all when left out), oldest first: at most the newest 200. When a message is sent, pages receive `chat_changed` over the WebSocket (no message in it) and ask here again with the last id they have. Needs `chat.use`.',
      security,
      parameters: [
        {
          name: 'after',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 0 },
          description: 'The last message id the page has',
        },
      ],
      responses: {
        '200': {
          description: 'The messages',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { type: 'array', items: message } },
              },
            },
          },
        },
        '400': { description: '`after` is not a message id' },
        ...errors,
      },
    },
    post: {
      tags,
      summary: 'Send a message',
      description:
        'Plain text, trimmed, 1 to 500 characters, from the signed-in user. At most 5 messages in 10 seconds per user. Pages then receive `chat_changed`. Needs `chat.use`.',
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['text'],
              properties: {
                text: { type: 'string', maxLength: 500, example: 'Ok' },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Sent',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { data: message } },
            },
          },
        },
        '400': { description: 'No text, or longer than 500 characters' },
        '429': {
          description:
            'Too many messages: `Retry-After` says in how many seconds',
        },
        ...errors,
      },
    },
  },
}
