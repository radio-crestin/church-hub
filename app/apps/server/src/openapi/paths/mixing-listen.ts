import { errorBody, json, security } from './mixing-schemas'

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const listenStatus = {
  type: ['object', 'null'],
  description:
    'The strip soloed alone on the phones now; null when nothing is.',
  properties: {
    strip: { type: 'string', example: 'ch/05' },
    label: { type: 'string', example: 'Ch 5' },
    mode: { type: ['string', 'null'], enum: ['pfl', 'afl', null] },
    since: { type: 'integer', description: 'Unix ms' },
    by: {
      type: 'object',
      properties: {
        userId: { type: ['integer', 'null'] },
        agent: { type: ['string', 'null'], example: 'Claude Code' },
      },
    },
    clearedSolos: {
      type: 'array',
      items: { type: 'string' },
      description:
        "The person's own solos, cleared for the listen and put back after it.",
    },
  },
}

const soloLoopReport = {
  type: 'object',
  properties: {
    loop: {
      type: ['object', 'null'],
      properties: {
        channels: {
          type: 'array',
          items: { type: 'integer' },
          example: [15, 16],
        },
        offsetDb: { type: 'number' },
        note: { type: 'string' },
      },
    },
    channels: { type: 'array', items: { type: 'integer' } },
    safe: {
      type: 'boolean',
      description:
        'Nothing feeds the phones back round, and the loop hears them.',
    },
    problems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          channel: { type: 'integer' },
          kind: {
            type: 'string',
            enum: ['unmuted', 'main', 'send', 'usbReturn', 'dca'],
          },
          severity: { type: 'string', enum: ['danger', 'warning'] },
          what: {
            type: 'string',
            description: 'In English, for agents and logs.',
          },
          send: {
            type: 'object',
            properties: {
              what: { type: 'string' },
              to: {
                type: 'object',
                properties: {
                  kind: {
                    type: 'string',
                    enum: ['bus', 'fxsend', 'matrix', 'extramain'],
                  },
                  number: { type: 'integer' },
                },
              },
              db: { type: 'number' },
            },
          },
          dcas: { type: 'array', items: { type: 'integer' } },
          fix: {
            type: 'object',
            description:
              'The write that puts it right (never made without the person).',
            properties: {
              address: { type: 'string' },
              value: { type: ['string', 'number'] },
            },
          },
        },
      },
    },
    usbSends: {
      type: 'array',
      items: { type: 'integer' },
      description:
        'The USB sends (X32: card outputs) carrying the loop: what Listen records.',
    },
  },
}

export const mixingListenPaths = {
  '/api/mixing/console/clear-solo': {
    post: {
      tags: ['Mixing'],
      summary: 'Clear solo',
      description:
        "The console's Clear solo: a listen on now ends, then every solo switch still on goes off, as one change-log group (undo solos them again). Needs `mixing.control`. MCP: mixing_clear_solo.",
      security,
      responses: {
        '200': {
          description: 'Cleared',
          content: data({
            type: 'object',
            properties: {
              cleared: {
                type: 'integer',
                description: 'How many solo switches it turned off',
              },
            },
          }),
        },
        '409': { description: 'No console connected', content: errorBody },
      },
    },
  },
  '/api/mixing/solo-loop': {
    get: {
      tags: ['Mixing'],
      summary: "The console's solo loop",
      description:
        "The chosen console's solo loop (its Phones out cabled back into one or two inputs), whether it is safe, each problem with the write that fixes it, and the USB sends carrying it. Set it with PUT /api/mixing/consoles/{id} `soloLoop`. Needs `mixing.view`.",
      security,
      responses: {
        '200': { description: 'The loop', content: data(soloLoopReport) },
        '409': { description: 'No console connected', content: errorBody },
      },
    },
  },
  '/api/mixing/listen': {
    get: {
      tags: ['Mixing'],
      summary: 'What is being listened to',
      description:
        'The strip soloed alone on the phones, or null. Needs `mixing.view`.',
      security,
      responses: {
        '200': { description: 'The listen', content: data(listenStatus) },
      },
    },
    post: {
      tags: ['Mixing'],
      summary: 'Listen to a strip',
      description:
        "Solos one strip alone on the console's phones: the console's other solos are cleared and remembered, and come back when the listen ends (a listen moved to another strip keeps them). Refuses a strip with no solo switch, and what would feed the solo loop into itself (the loop channel, or a mix carrying it). Its solo writes are one change-log group. Needs `mixing.control`; a `mode` (the console's PFL/AFL setting, `/config/solo/*`) also needs `mixing.setup`. MCP: mixing_listen.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['strip'],
          properties: {
            strip: {
              type: 'string',
              example: 'ch/05',
              description:
                'As the console names it: ch/05, bus/1, lr, main/st, dca/2',
            },
            mode: {
              type: 'string',
              enum: ['pfl', 'afl'],
              description:
                "Pre- or after-fader; left out keeps the console's setting",
            },
          },
        }),
      },
      responses: {
        '200': { description: 'Listening', content: data(listenStatus) },
        '400': {
          description: 'No solo switch, or unsafe for the solo loop',
          content: errorBody,
        },
        '403': {
          description: 'A mode without `mixing.setup`',
          content: errorBody,
        },
        '409': { description: 'No console connected', content: errorBody },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Stop listening',
      description:
        'Puts every solo switch and solo setting back as the console had them, as one change-log group. Needs `mixing.control`. MCP: mixing_listen with stop.',
      security,
      responses: {
        '200': {
          description: 'Ended',
          content: data({
            type: 'object',
            properties: {
              restoreFailed: { type: 'array', items: { type: 'string' } },
            },
          }),
        },
      },
    },
  },
}
