import { WEBHOOK_TEST_EVENT } from '../../service/webhooks/types'

const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Webhooks']

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const json = (schema: unknown) => ({
  content: { 'application/json': { schema } },
})
const data = (schema: unknown) =>
  json({ type: 'object', properties: { data: schema } })

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
}

const denied = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
}
const notFound = { '404': { $ref: '#/components/responses/NotFound' } }
const invalid = {
  '400': {
    description:
      'A bad field (no name, no URL, not an http(s) URL, a link-local URL, no or unknown events), or a new URL without the secret',
    ...json(ref('Error')),
  },
}

export const webhooksPaths = {
  '/api/webhooks': {
    get: {
      tags,
      summary: 'List the webhooks',
      description:
        'Needs settings.edit: a webhook’s URL is a secret. URLs come masked (scheme and host), secrets never.',
      security,
      responses: {
        '200': {
          description: 'Every webhook, oldest first',
          ...data({ type: 'array', items: ref('Webhook') }),
        },
        ...denied,
      },
    },
    post: {
      tags,
      summary: 'Add a webhook',
      description: 'Needs settings.edit.',
      security,
      requestBody: { required: true, ...json(ref('WebhookInput')) },
      responses: {
        '201': { description: 'Added', ...data(ref('Webhook')) },
        ...invalid,
        ...denied,
      },
    },
  },
  '/api/webhooks/events': {
    get: {
      tags,
      summary: 'The events a webhook can receive',
      description:
        'Needs settings.view. Grouped: the livestream’s (`stream.*`), what the screens show (`song.*`, `bible.*`, `announcement.*`, `media.*`, `screen.*`, `presentation.cleared`) and OBS’s.',
      security,
      responses: {
        '200': {
          description: 'The groups, in order',
          ...data({ type: 'array', items: ref('WebhookEventGroup') }),
        },
        ...denied,
      },
    },
  },
  '/api/webhooks/{id}': {
    put: {
      tags,
      summary: 'Change a webhook',
      description:
        'Needs settings.edit. Fields left out keep their saved values; an empty secret keeps the saved one for the same URL.',
      security,
      parameters: [idParam],
      requestBody: { required: true, ...json(ref('WebhookInput')) },
      responses: {
        '200': { description: 'Saved', ...data(ref('Webhook')) },
        ...invalid,
        ...denied,
        ...notFound,
      },
    },
    delete: {
      tags,
      summary: 'Delete a webhook and its deliveries',
      description: 'Needs settings.edit.',
      security,
      parameters: [idParam],
      responses: {
        '200': {
          description: 'Deleted',
          ...data({
            type: 'object',
            properties: { success: { type: 'boolean' } },
          }),
        },
        ...denied,
        ...notFound,
      },
    },
  },
  '/api/webhooks/{id}/test': {
    post: {
      tags,
      summary: 'Send a test event',
      description: `Needs settings.edit. POSTs a \`${WEBHOOK_TEST_EVENT}\` event, built like a live one from the stream and the screens now, once (no retries), and records it with the deliveries.`,
      security,
      parameters: [idParam],
      responses: {
        '200': {
          description: 'How the receiver answered',
          ...data(ref('WebhookDelivery')),
        },
        '400': {
          description:
            'It has no URL (a restore on another computer cleared it): enter it again',
          ...json(ref('Error')),
        },
        ...denied,
        ...notFound,
      },
    },
  },
  '/api/webhooks/{id}/deliveries': {
    get: {
      tags,
      summary: 'A webhook’s recent deliveries',
      description: 'Needs settings.edit. The last 20, newest first.',
      security,
      parameters: [idParam],
      responses: {
        '200': {
          description: 'Its deliveries',
          ...data({ type: 'array', items: ref('WebhookDelivery') }),
        },
        ...denied,
        ...notFound,
      },
    },
  },
}

/**
 * What a webhook receives (OpenAPI 3.1 `webhooks`): the API docs show it
 * under Webhooks › live-event.
 */
export const liveEventWebhooks = {
  'live-event': {
    post: {
      tags,
      summary: 'A live event, POSTed to each webhook that receives it',
      description: [
        'Church Hub’s webhook format (version 1), field by field in docs/webhooks.md. Each webhook gets the events it picked in Settings › Webhooks, in order, one at a time.',
        '',
        '- Answer 2xx within 5 s: that is a delivery. No answer, 429 or 5xx is retried after 1 s, 5 s and 25 s (4 attempts in all); any other answer, a 3xx included (redirects are not followed), is final.',
        '- At least once: deduplicate by `X-ChurchHub-Delivery`, the event’s `id`, the same on every retry and in every webhook.',
        '- With a signing secret, `X-ChurchHub-Signature` is `sha256=` and the hex HMAC-SHA256 of the raw body, keyed with the secret. Compute it over the bytes received, before parsing, and compare in constant time.',
        '- `webhook.test` comes only from Send test: the same envelope, sent once.',
      ].join('\n'),
      parameters: [
        {
          name: 'User-Agent',
          in: 'header',
          required: true,
          schema: { type: 'string', const: 'ChurchHub-Webhooks/1' },
        },
        {
          name: 'X-ChurchHub-Event',
          in: 'header',
          required: true,
          description: 'The event’s name, as in the body',
          schema: { type: 'string', example: 'song.shown' },
        },
        {
          name: 'X-ChurchHub-Delivery',
          in: 'header',
          required: true,
          description: 'The event’s id: the same on every retry',
          schema: {
            type: 'string',
            example: 'evt_8f14e45f-ceea-467f-a0e6-ae3c5f8e1d2b',
          },
        },
        {
          name: 'X-ChurchHub-Signature',
          in: 'header',
          required: false,
          description: 'Only when the webhook has a signing secret',
          schema: {
            type: 'string',
            pattern: '^sha256=[0-9a-f]{64}$',
            example:
              'sha256=6f1c0e0d5b7c2c43a2d4c2f1e0f9b8a7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1',
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: ref('LiveEvent'),
          },
        },
      },
      responses: {
        '200': { description: 'Any 2xx acknowledges the event' },
      },
    },
  },
}
