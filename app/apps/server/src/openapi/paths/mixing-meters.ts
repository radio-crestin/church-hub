import { errorBody, json, security } from './mixing-schemas'

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const ageMs = {
  type: ['integer', 'null'],
  description: 'How old the newest frame is; null when none came.',
}

const gainReduction = {
  type: 'object',
  description:
    'How far the gate and the compressor turn the strip down now, in dB (0 or less).',
  properties: { gate: { type: 'number' }, comp: { type: 'number' } },
}

const notConnected = {
  description: 'The mixer is not connected',
  content: errorBody,
}

const badInput = {
  description: 'A query or body value is out of range',
  content: errorBody,
}

const reading =
  'The console streams meters only while someone watches them: a read starts them for 10 s (the first read waits up to 1.5 s for a frame), and a page or a recording watching keeps them going.'

const wholeQuery = (name: string, min: number, max: number, about: string) => ({
  name,
  in: 'query',
  required: false,
  schema: { type: 'integer', minimum: min, maximum: max },
  description: about,
})

export const mixingMetersPaths = {
  '/api/mixing/meters/ticket': {
    post: {
      tags: ['Mixing'],
      summary: 'A ticket to watch meters on /ws',
      description:
        'A one-time ticket (60 s) the page shows in its first `mixing_meters` message: the socket itself carries no user, so this is how it proves `mixing.view`. Needs `mixing.view`; the set `inputs` (this computer’s microphones and sound cards, listened to only while someone watches) also `mixing.control`.',
      security,
      responses: {
        '200': {
          description: 'The ticket',
          content: data({
            type: 'object',
            properties: { ticket: { type: 'string' } },
          }),
        },
      },
    },
  },
  '/api/mixing/meters/streaming': {
    get: {
      tags: ['Mixing'],
      summary: 'Whether the console streams meters now',
      description:
        'True only while a page, an agent or a recording watches that set: the console stops streaming once nobody does. Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'What streams',
          content: data({
            type: 'object',
            properties: {
              levels: { type: 'boolean' },
              rta: { type: 'boolean' },
              console: {
                type: 'boolean',
                description:
                  "The console's other meters (X Air: sockets, USB, effects, outputs, automix, DCAs), for Mixer › More › All meters",
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/meters': {
    get: {
      tags: ['Mixing'],
      summary: 'Every meter of the console, by category',
      description: `The console's own meter banks, by channel label (\`ch/01\`, \`gate/ch/01\`, \`main/st/L\`…), in dBFS. A level at -6 dB or more is \`hot\`, at -0.5 or more \`clip\`; gain reduction is never flagged. ${reading} Needs \`mixing.view\`.`,
      security,
      parameters: [
        {
          name: 'category',
          in: 'query',
          required: false,
          schema: {
            type: 'string',
            enum: [
              'all',
              'input',
              'gate',
              'compressor',
              'bus',
              'main',
              'main_out',
              'matrix',
              'console',
              'console_in',
              'console_fx',
              'console_out',
              'console_automix',
              'console_dca',
            ],
            default: 'all',
          },
          description:
            "`all`: every strip's meters. `console` and `console_*`: an X Air's other banks (inputs and USB returns, effects, outputs, automix gains, DCAs), what Mixer › More › All meters shows; 400 on a console without them.",
        },
      ],
      responses: {
        '200': {
          description: 'The meters',
          content: data({
            type: 'object',
            properties: {
              ageMs,
              meters: {
                type: 'object',
                description: 'By category',
                additionalProperties: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      channel: { type: 'string' },
                      db: { type: 'number' },
                      flag: {
                        type: ['string', 'null'],
                        enum: ['hot', 'clip', null],
                      },
                    },
                  },
                },
              },
            },
          }),
        },
        '400': badInput,
        '409': notConnected,
      },
    },
  },
  '/api/mixing/levels': {
    get: {
      tags: ['Mixing'],
      summary: 'Each strip’s level and gain reduction',
      description: `By strip path (\`ch/01\`, \`bus/01\`, \`main/st\`; X Air: \`lr\`, WING: \`main/1\`), the loudest level of the last 50 ms in dBFS: channels before the fader, buses and the main after it. ${reading} Needs \`mixing.view\`.`,
      security,
      responses: {
        '200': {
          description: 'The levels',
          content: data({
            type: 'object',
            properties: {
              ageMs,
              levels: {
                type: 'object',
                additionalProperties: { type: 'number' },
              },
              gainReduction: {
                type: 'object',
                additionalProperties: gainReduction,
              },
            },
          }),
        },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/rta': {
    get: {
      tags: ['Mixing'],
      summary: 'The analyser now',
      description: `dB per band, 20 Hz to 18.66 kHz on a log scale. \`available: false\` when the console has no analyser or sent no frame yet. ${reading} Needs \`mixing.view\`.`,
      security,
      responses: {
        '200': {
          description: 'The bands',
          content: data({
            type: 'object',
            properties: {
              available: { type: 'boolean' },
              ageMs,
              frequencies: { type: 'array', items: { type: 'number' } },
              bins: { type: 'array', items: { type: 'number' } },
            },
          }),
        },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/rta/recording': {
    post: {
      tags: ['Mixing'],
      summary: 'Start recording the analyser and the levels',
      description:
        'Records a frame every `intervalMs` (the analyser bands and every strip’s level) until stopped or `maxDurationSeconds`; a new recording replaces the last one. Kept in memory for the spectrogram routes. Needs `mixing.view`.',
      security,
      requestBody: {
        required: false,
        content: json({
          type: 'object',
          properties: {
            intervalMs: {
              type: 'integer',
              minimum: 20,
              maximum: 5000,
              default: 100,
            },
            maxDurationSeconds: { type: 'integer', minimum: 1, maximum: 3600 },
            source: {
              type: ['string', 'null'],
              description:
                'The strip the analyser measures for the whole recording (`ch/13`, a strip of the connected mixer other than a DCA; anything else is a 400). X Air and the practice mixer point it, an X32 measures what its own RTA source is. Null records whatever the console measures.',
            },
          },
          example: { intervalMs: 100, maxDurationSeconds: 30, source: 'ch/13' },
        }),
      },
      responses: {
        '200': {
          description: 'Recording',
          content: data({
            type: 'object',
            properties: {
              id: { type: 'string' },
              intervalMs: { type: 'integer' },
              source: {
                type: ['string', 'null'],
                description:
                  'The strip the analyser really measures; null when the console could not be pointed, or none was asked for.',
              },
            },
          }),
        },
        '400': badInput,
        '409': notConnected,
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Stop the recording',
      description:
        'Stops it and keeps its frames. `data` is null when none was recording. Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'What it recorded',
          content: data({
            type: ['object', 'null'],
            properties: {
              id: { type: 'string' },
              durationMs: { type: 'integer' },
              sampleCount: { type: 'integer' },
              frequencies: { type: 'array', items: { type: 'number' } },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/rta/recording/summary': {
    get: {
      tags: ['Mixing'],
      summary: 'The latest recording as text',
      description:
        'For an agent that reads rather than looks: each strip’s average and peak, an ASCII heat map of the analyser over time, and its octave averages. Needs `mixing.view`.',
      security,
      parameters: [
        wholeQuery(
          'maxColumns',
          10,
          300,
          'Time columns of the heat map (default 60).',
        ),
      ],
      responses: {
        '200': {
          description: 'The summary',
          content: data({
            type: 'object',
            properties: { text: { type: 'string' } },
          }),
        },
        '400': {
          description: 'No recording yet, or a bad value',
          content: errorBody,
        },
      },
    },
  },
  '/api/mixing/rta/recording/spectrogram': {
    get: {
      tags: ['Mixing'],
      summary: 'The latest recording as a spectrogram image',
      description:
        'A greyscale PNG, drawn on the server for agents: time across, frequency (`frequency`, low at the bottom) or the strips (`strips`, one row each) down; brighter is louder. The header `X-Spectrogram` says its kind and size. At most 4 megapixels (columns × cellWidth × rows × cellHeight); a bigger one is a 400. The MCP tool returns the same image as image content. Needs `mixing.view`.',
      security,
      parameters: [
        {
          name: 'kind',
          in: 'query',
          required: false,
          schema: {
            type: 'string',
            enum: ['frequency', 'strips'],
            default: 'frequency',
          },
        },
        wholeQuery(
          'maxColumns',
          10,
          1000,
          'Time columns at most (default 300); longer recordings are folded, loudest wins.',
        ),
        wholeQuery('cellWidth', 1, 20, 'Pixels per time column (default 5).'),
        wholeQuery(
          'cellHeight',
          1,
          30,
          'Pixels per row: an analyser band or a strip (default 12).',
        ),
      ],
      responses: {
        '200': {
          description: 'The image',
          content: {
            'image/png': { schema: { type: 'string', format: 'binary' } },
          },
        },
        '400': {
          description:
            'No recording with frames yet, a bad value, or an image over 4 megapixels',
          content: errorBody,
        },
      },
    },
  },
}
