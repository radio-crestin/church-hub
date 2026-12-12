import { LIVE_EVENT_NAMES } from '../../service/live-events/types'
import { DELIVERY_FAILURES } from '../../service/webhooks/deliveryFailure'

const eventNames = {
  type: 'array',
  items: { type: 'string', enum: [...LIVE_EVENT_NAMES] },
  description: 'The live events it receives',
}

export const webhookSchemas = {
  Webhook: {
    type: 'object',
    description:
      'A URL that receives live events. Its URL (which may carry a token) and its secret are never returned.',
    properties: {
      id: { type: 'string', format: 'uuid' },
      name: { type: 'string', example: 'Church website' },
      maskedUrl: {
        type: 'string',
        nullable: true,
        example: 'https://hooks.slack.com/…',
        description: 'The URL’s scheme and host only; null when it has none',
      },
      hasUrl: {
        type: 'boolean',
        description:
          'False after a restore on another computer: the URL is entered again',
      },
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
      'A webhook to save. On PUT, fields left out keep their saved values, and so does an empty `url` or `secret`.',
    required: ['name', 'url', 'events'],
    properties: {
      name: { type: 'string', minLength: 1 },
      url: {
        type: 'string',
        format: 'uri',
        description:
          'http or https; LAN and loopback addresses are allowed, link-local ones (169.254.0.0/16, fe80::/10) are not. It may carry a token (in user:password@, the path or the query): it is kept sealed and never returned.',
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
        enum: [...DELIVERY_FAILURES, null],
        description:
          'Why the last attempt got no HTTP answer, as a category (never the network error’s text); null when the receiver answered',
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
