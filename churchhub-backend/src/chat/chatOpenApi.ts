import {
  CHAT_CHURCH_APPENDS_PER_MINUTE,
  CHAT_USER_APPENDS_PER_DAY,
  CHAT_USER_APPENDS_PER_MINUTE,
} from './constants'

/**
 * The OpenAPI paths and schemas of the encrypted chat log (/chat/*,
 * src/routes/chat.ts), merged into the service's document (sync/openapi.ts).
 */
const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
})
const json = (description: string, schema: object) => ({
  description,
  content: { 'application/json': { schema } },
})

const churchId = { name: 'churchId', in: 'path', required: true, schema: { type: 'string' } }
const RATE_LIMIT = 'per device: CHAT_RATE_LIMIT_PER_MINUTE, default 300'
const refusals = (permission: string, rateLimit = RATE_LIMIT) => ({
  '401': error('Missing, invalid or revoked token (unauthorized)'),
  '403': error(
    `The church’s chat log is off (chat_not_enabled: a Church Hub super admin turns it on in the admin panel), or the device lacks ${permission} (forbidden, with permission)`
  ),
  '409': error('Another PC holds the church server’s token (server_in_use, the church PC only)'),
  '429': error(`Too many calls (rate_limited, ${rateLimit}); Retry-After says when to try again`),
  '503': error('Sync is not configured (not_configured), not the Node runtime (not_available), or too many concurrent writes (busy: try again)'),
})
const stored = {
  type: 'object',
  properties: {
    seq: { type: 'integer', minimum: 1, description: 'The message’s place in the church’s chat' },
    at: { type: 'integer', description: 'Epoch ms the backend stored it' },
    duplicate: { type: 'boolean', description: 'A resend: the device had already sent this messageId' },
  },
  required: ['seq', 'at', 'duplicate'],
}
const AUTH =
  'Device tokens as /sync, checked against the church state this process read in the last 15 s; a device removed through this backend is refused at once (the state it caches is dropped on every write). Node runtime only.'

export const chatSchemas = {
  ChatMessage: {
    type: 'object',
    description: 'One message of the log: the device’s sealed envelope and what the backend vouches for.',
    properties: {
      seq: { type: 'integer', minimum: 1, description: '+1 per message, per church: the order every device shows' },
      messageId: { type: 'string', description: 'The sending device’s id for it' },
      userId: { type: ['string', 'null'], description: 'The sending device’s user, as its token says; null: the church PC' },
      keyId: { type: 'string', description: 'Which chat key generation sealed it' },
      ciphertext: { type: 'string', description: 'base64url: the backend never reads it' },
      at: { type: 'integer', description: 'Epoch ms the backend stored it' },
    },
    required: ['seq', 'messageId', 'userId', 'keyId', 'ciphertext', 'at'],
  },
  ChatMessageList: {
    type: 'object',
    properties: {
      messages: { type: 'array', items: { $ref: '#/components/schemas/ChatMessage' }, maxItems: 200 },
      cursor: { type: 'integer', minimum: 0, description: 'The `after` of the next call' },
      oldestSeq: {
        type: 'integer',
        minimum: 1,
        description: 'Every message before it is gone (cleared, or older than 90 days): a device drops what it keeps of them',
      },
      more: { type: 'boolean', description: 'More messages follow these: call again at once, after `cursor`' },
    },
    required: ['messages', 'cursor', 'oldestSeq', 'more'],
  },
}

export const chatOpenApiPaths = {
  '/chat/churches/{churchId}/messages': {
    post: {
      summary: 'Append a chat message',
      description: `Stores the device’s sealed message as the church’s next seq, in the private states bucket (sealed again, AES-256-GCM), kept 90 days and within 100 MB per church (past it, the oldest pages go). A resend with a messageId the same device already used (in its newest 100-200 messages) is not stored again: it answers the first one’s seq (200, duplicate). Needs chat.use. ${AUTH}`,
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                messageId: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,64}$', description: 'The device’s own id for the message, kept on a resend' },
                keyId: { type: 'string', pattern: '^[A-Za-z0-9_.-]{1,64}$', description: 'Which chat key generation sealed it' },
                ciphertext: { type: 'string', pattern: '^[A-Za-z0-9_-]+$', description: 'The sealed envelope, base64url without padding: at most 4 KiB decoded' },
              },
              required: ['messageId', 'keyId', 'ciphertext'],
            },
          },
        },
      },
      responses: {
        '201': json('Stored', stored),
        '200': json('A resend: already stored', stored),
        '400': error('A malformed body (invalid_request)'),
        '413': error('The ciphertext is over 4 KiB, or the body over 8 KiB (too_large)'),
        ...refusals(
          'chat.use',
          `${RATE_LIMIT}; per member, all their devices together, ${CHAT_USER_APPENDS_PER_MINUTE} messages a minute (CHAT_USER_RATE_LIMIT_PER_MINUTE; the PC: its own) and ${CHAT_USER_APPENDS_PER_DAY} a day (CHAT_USER_RATE_LIMIT_PER_DAY; not the PC); and ${CHAT_CHURCH_APPENDS_PER_MINUTE} messages a minute per church`
        ),
      },
    },
    get: {
      summary: 'The chat messages after a cursor',
      description: `The church’s messages after seq \`after\`, oldest first, at most 200. With \`wait\` (seconds), when there are none (and no clear since the \`oldestSeq\` the device passes) it waits that long for a change (a message, a clear) and answers once one comes: a long poll, new messages reach it within about a second. A device opening the chat calls once without \`wait\` and drops what it keeps before \`oldestSeq\`. Needs chat.use. ${AUTH}`,
      security: [{ deviceToken: [] }],
      parameters: [
        churchId,
        { name: 'after', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 }, description: 'The last seq the device has (the previous answer’s cursor)' },
        { name: 'wait', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 25, default: 0 }, description: 'Seconds to wait for a change when there is nothing new' },
        { name: 'oldestSeq', in: 'query', schema: { type: 'integer', minimum: 0 }, description: 'The previous answer’s oldestSeq: a higher one now (a clear since) answers at once' },
      ],
      responses: {
        '200': json('The messages', { $ref: '#/components/schemas/ChatMessageList' }),
        '400': error('after, wait or oldestSeq out of range (invalid_request)'),
        ...refusals('chat.use'),
      },
    },
    delete: {
      summary: 'Clear the church’s chat',
      description: `Deletes every message; seqs go on after them, and every device learns it from \`oldestSeq\`. A message sent while it runs is kept. Needs chat.manage. ${AUTH}`,
      security: [{ deviceToken: [] }],
      parameters: [churchId],
      responses: {
        '204': { description: 'Cleared' },
        ...refusals('chat.manage'),
      },
    },
  },
}
