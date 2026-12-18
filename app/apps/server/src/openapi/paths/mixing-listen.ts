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

export const mixingListenPaths = {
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
        "Solos one strip alone on the console's phones: the console's other solos are cleared and remembered, and come back when the listen ends (a listen moved to another strip keeps them). Refuses a strip with no solo switch, and what would feed the solo loop into itself (the loop channel, or a mix carrying it). Needs `mixing.control`.",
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
        '409': { description: 'No console connected', content: errorBody },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Stop listening',
      description:
        'Puts every solo switch and solo setting back as the console had them. Needs `mixing.control`.',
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
