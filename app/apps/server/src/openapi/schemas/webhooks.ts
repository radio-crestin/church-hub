import { LIVE_EVENT_NAMES } from '../../service/live-events/types'

const eventNames = {
  type: 'array',
  items: { type: 'string', enum: [...LIVE_EVENT_NAMES] },
  description: 'The live events it receives',
}

export const webhookSchemas = {
  Webhook: {
    type: 'object',
    description:
      'A URL that receives live events. Its secret is never returned.',
    properties: {
      id: { type: 'string', format: 'uuid' },
      name: { type: 'string', example: 'Church website' },
      url: { type: 'string', format: 'uri' },
      events: eventNames,
      isEnabled: { type: 'boolean' },
      hasSecret: {
        type: 'boolean',
        description: 'It signs its bodies (`X-ChurchHub-Signature`)',
      },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
      lastDelivery: {
        anyOf: [
          { $ref: '#/components/schemas/WebhookDelivery' },
          { type: 'null' },
        ],
      },
    },
  },
  WebhookInput: {
    type: 'object',
    description:
      'A webhook to save. On PUT, fields left out keep their saved values.',
    required: ['name', 'url', 'events'],
    properties: {
      name: { type: 'string', minLength: 1 },
      url: {
        type: 'string',
        format: 'uri',
        description: 'http or https; LAN and loopback addresses are allowed',
      },
      secret: {
        type: 'string',
        description:
          'Signs each body with HMAC-SHA256. Empty or left out keeps the saved one, but only for the same URL: a new URL needs it again.',
      },
      events: { ...eventNames, minItems: 1 },
      isEnabled: { type: 'boolean', default: true },
    },
  },
  WebhookDelivery: {
    type: 'object',
    description: 'One event’s final outcome, after its retries',
    properties: {
      id: { type: 'integer' },
      webhookId: { type: 'string' },
      eventId: { type: 'string', description: 'The LiveEvent’s id' },
      event: { type: 'string', example: 'song.shown' },
      statusCode: {
        type: 'integer',
        nullable: true,
        description: 'The receiver’s last HTTP status; null when none answered',
      },
      ok: { type: 'boolean', description: 'The receiver answered 2xx' },
      error: {
        type: 'string',
        nullable: true,
        description: 'Why the last attempt failed: a network error, a timeout',
      },
      attempts: { type: 'integer', minimum: 1, maximum: 4 },
      durationMs: {
        type: 'integer',
        description: 'How long the last attempt took',
      },
      deliveredAt: { type: 'string', format: 'date-time' },
    },
  },
  WebhookEventGroup: {
    type: 'object',
    properties: {
      id: { type: 'string', enum: ['livestream', 'presentation', 'obs'] },
      events: eventNames,
    },
  },
}
