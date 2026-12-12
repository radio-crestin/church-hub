const sharedScreen = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    screenId: { type: 'integer', description: 'The screen it shows' },
    createdAt: { type: 'integer', description: 'Epoch ms' },
    expiresAt: {
      type: 'integer',
      nullable: true,
      description: 'Epoch ms; null: until revoked',
    },
    followHidden: {
      type: 'boolean',
      description:
        'Viewers go blank when the screen is hidden (else they keep the last slide)',
    },
    url: {
      type: 'string',
      description:
        "The viewers' link: the public web app's watch page under the church's address (/<slug>/watch, or /watch before it has one), with the channel in its fragment. Short (#c=v2…, 128 bits; the relay as &r=… when it isn't the hub's; viewers read this PC's room from the snapshots) when the relay took the short channel as the link was made; else long (#c=v1…&r=<relay>&p=<this PC's room>), which every web app opens, as are links made before short ones. A link keeps its form.",
    },
    viewers: {
      type: 'integer',
      description: 'Watching now, through the relay and directly',
    },
  },
}

const json = (description: string, schema: object) => ({
  description,
  content: { 'application/json': { schema } },
})

const errorResponse = (description: string) =>
  json(description, {
    type: 'object',
    properties: { error: { type: 'string' } },
  })

const security = [{ bearerAuth: [] }, { cookieAuth: [] }]
const tags = ['Shared Screens']

export const sharedScreenPaths = {
  '/api/shared-screens': {
    get: {
      tags,
      summary: 'List the shared screens',
      description:
        'The links that stand (not revoked, not expired), newest first, with how many watch each now. Needs displays.edit.',
      security,
      parameters: [
        {
          name: 'screenId',
          in: 'query',
          required: false,
          schema: { type: 'integer' },
          description: "Only this screen's links",
        },
      ],
      responses: {
        '200': json('The links', {
          type: 'object',
          properties: { data: { type: 'array', items: sharedScreen } },
        }),
        '403': errorResponse('Missing displays.edit'),
      },
    },
    post: {
      tags,
      summary: 'Share a screen',
      description:
        "A new link anyone watches the screen live with, in a browser, with no account: it shows that screen and nothing else, and can't control anything. This PC sends small snapshots (ids and slide positions) and the content they point at once, by hash, to the relay, which fans them out; a few viewers near the church get them from this PC directly over WebRTC. Needs displays.edit.",
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['screenId'],
              properties: {
                screenId: { type: 'integer' },
                expiresInHours: {
                  type: 'number',
                  nullable: true,
                  description: 'Up to 744 (a month); null: until revoked',
                },
                followHidden: { type: 'boolean', default: true },
              },
            },
          },
        },
      },
      responses: {
        '201': json('The link', {
          type: 'object',
          properties: { data: sharedScreen },
        }),
        '400': errorResponse('Not a screen id, or an expiry out of range'),
        '403': errorResponse('Missing displays.edit'),
        '404': errorResponse('No such screen'),
      },
    },
  },
  '/api/shared-screens/qr': {
    put: {
      tags,
      summary: "Show a screen's live link as a QR code on it",
      description:
        "While shown, the screen (its window, its browser tabs, its previews and its viewers) shows its newest live link as a full-screen QR code with a line asking to scan it, instead of its content, hidden or not, until it is turned off. It follows the screen's newest link and goes when its links are all revoked or expired. Sent to the clients in the presentation state's `shareQr`; kept for this run of the app only. Needs displays.edit.",
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['screenId', 'shown'],
              properties: {
                screenId: { type: 'integer' },
                shown: {
                  type: 'boolean',
                  description: 'true: the QR code; false: its content again',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': json('What the screen shows', {
          type: 'object',
          properties: {
            data: {
              type: 'object',
              properties: {
                screenId: { type: 'integer' },
                url: {
                  type: 'string',
                  nullable: true,
                  description: 'The link the QR code encodes; null: turned off',
                },
              },
            },
          },
        }),
        '400': errorResponse('Not a screen id, or shown not a boolean'),
        '403': errorResponse('Missing displays.edit'),
        '409': errorResponse('The screen has no live link to show'),
      },
    },
  },
  '/api/shared-screens/{id}': {
    delete: {
      tags,
      summary: 'Stop sharing a screen',
      description:
        'Revokes the link: its viewers are told within seconds and see that it no longer works; it never opens again. Needs displays.edit.',
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: {
        '200': json('Revoked', {
          type: 'object',
          properties: {
            data: {
              type: 'object',
              properties: { revoked: { type: 'boolean' } },
            },
          },
        }),
        '403': errorResponse('Missing displays.edit'),
        '404': errorResponse('No such link'),
      },
    },
  },
}
