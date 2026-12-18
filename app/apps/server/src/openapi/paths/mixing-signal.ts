const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  description:
    'The page, from signal_phone_start: 24 hex characters (96 random bits), the only key',
  schema: { type: 'string', pattern: '^[0-9a-f]{24}$' },
}

const message = {
  type: 'object',
  nullable: true,
  properties: {
    text: {
      type: 'string',
      description: "The agent's words, or Church Hub's in English",
    },
    tone: { type: 'string', enum: ['info', 'ok', 'warn'] },
    at: { type: 'string', format: 'date-time' },
    key: {
      type: 'string',
      description:
        "One of Church Hub's own messages, which the page shows in the phone's language",
    },
    values: { type: 'object', additionalProperties: true },
  },
}

const phone = {
  type: 'object',
  nullable: true,
  properties: {
    state: {
      type: 'string',
      enum: ['playing', 'stopped', 'ended', 'at-mic', 'tapped', 'skipped'],
    },
    step: { type: 'integer', description: '0-based' },
    source: { type: 'string', enum: ['signal', 'own-file'] },
    fileName: { type: 'string' },
    promptId: { type: 'string' },
    atMs: { type: 'integer' },
  },
}

const view = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    signal: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: ['pink-noise', 'sweep', 'tone', 'voice', 'voice-synthetic'],
        },
      },
    },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          detail: { type: 'string' },
          instruction: { type: 'string' },
        },
      },
    },
    step: { type: 'integer', description: 'The step shown, 0-based' },
    status: { type: 'string', enum: ['active', 'done', 'cancelled'] },
    message,
    prompt: {
      type: 'object',
      nullable: true,
      properties: {
        id: { type: 'string' },
        text: { type: 'string' },
        button: { type: 'string' },
        countdownS: { type: 'number' },
        seconds: { type: 'number' },
        atMs: { type: 'integer' },
      },
    },
    allowOwnFile: { type: 'boolean' },
    phone,
    expiresInS: { type: 'integer' },
  },
}

const expired = {
  description: 'The link expired (three hours) or never existed',
  content: {
    'application/json': {
      schema: { type: 'object', properties: { error: { type: 'string' } } },
    },
  },
}

const tags = ['Mixing']

/** The phone test-signal page's public API (service/mixing/signal, routes/mixing-signal.ts). */
export const mixingSignalPaths = {
  '/api/mixing/signal/{id}': {
    get: {
      tags,
      summary: 'What the phone test-signal page shows',
      description:
        "The page's title, signal, steps (their words, never their channels), current step, latest message, one-button prompt and the phone's last action. Public: the link is the key.",
      security: [],
      parameters: [idParam],
      responses: {
        '200': {
          description: 'The page',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { data: view } },
            },
          },
        },
        '404': expired,
      },
    },
  },
  '/api/mixing/signal/{id}/events': {
    get: {
      tags,
      summary: 'The page, pushed as it changes',
      description:
        "Server-sent events while the page is open: `state` ({type, view}) first and on every change; `level` ({type, db}) with the mic's channel as the console hears it (dBFS), about 20 a second while a check listens. Nothing else flows.",
      security: [],
      parameters: [idParam],
      responses: {
        '200': {
          description: 'An event stream',
          content: { 'text/event-stream': { schema: { type: 'string' } } },
        },
        '404': expired,
      },
    },
  },
  '/api/mixing/signal/{id}/audio.wav': {
    get: {
      tags,
      summary: 'The test signal',
      description:
        'A mono 16-bit WAV the phone loops: pink noise, a sweep, a tone or a voice sample.',
      security: [],
      parameters: [idParam],
      responses: {
        '200': {
          description: 'The signal',
          content: {
            'audio/wav': { schema: { type: 'string', format: 'binary' } },
          },
        },
        '404': expired,
      },
    },
  },
  '/api/mixing/signal/{id}/phone': {
    post: {
      tags,
      summary: 'What the phone did',
      description:
        "Play, Stop, \"I'm at the mic\", or a prompt's tap or skip; the agent's signal_phone_check waits for it.",
      security: [],
      parameters: [idParam],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['state', 'step', 'source'],
              properties: {
                state: phone.properties.state,
                step: phone.properties.step,
                source: phone.properties.source,
                fileName: { type: 'string', maxLength: 120 },
                promptId: { type: 'string', maxLength: 32 },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Kept',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { ok: { type: 'boolean' } },
                  },
                },
              },
            },
          },
        },
        '400': {
          ...expired,
          description: 'An unknown state, source or step',
        },
        '404': expired,
      },
    },
  },
}
