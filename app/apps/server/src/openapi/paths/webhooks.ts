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
      'A bad field (no name, not an http(s) URL, no or unknown events), or a new URL without the secret',
    ...json(ref('Error')),
  },
}

export const webhooksPaths = {
  '/api/webhooks': {
    get: {
      tags,
      summary: 'List the webhooks',
      description: 'Needs settings.view. Secrets are never returned.',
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
        ...denied,
        ...notFound,
      },
    },
  },
  '/api/webhooks/{id}/deliveries': {
    get: {
      tags,
      summary: 'A webhook’s recent deliveries',
      description: 'Needs settings.view. The last 20, newest first.',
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
        'Church Hub POSTs each event a webhook picked in Settings › Webhooks, in order, one at a time per webhook.',
        '',
        'Headers:',
        '- `User-Agent: ChurchHub-Webhooks/1`',
        '- `X-ChurchHub-Event`: the event’s name, e.g. `song.shown`',
        '- `X-ChurchHub-Delivery`: the event’s id (the same on every retry)',
        '- `X-ChurchHub-Signature: sha256=<hex>`: the HMAC-SHA256 of the raw body with the webhook’s secret; none when it has no secret. Compute it over the bytes received, before parsing, and compare in constant time.',
        '',
        'Answer 2xx within 5 s. A network error, a timeout, 429 or 5xx is retried after 1 s, 5 s and 25 s (4 attempts in all); any other answer is final. Redirects are not followed.',
      ].join('\n'),
      parameters: [
        {
          name: 'X-ChurchHub-Event',
          in: 'header',
          required: true,
          schema: { type: 'string', example: 'song.shown' },
        },
        {
          name: 'X-ChurchHub-Delivery',
          in: 'header',
          required: true,
          schema: { type: 'string' },
        },
        {
          name: 'X-ChurchHub-Signature',
          in: 'header',
          required: false,
          schema: { type: 'string', example: 'sha256=5d41402abc4b2a76…' },
        },
      ],
      requestBody: { required: true, ...json(ref('LiveEvent')) },
      responses: {
        '200': { description: 'Any 2xx acknowledges the event' },
      },
    },
  },
}
