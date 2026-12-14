const security = [{ bearerAuth: [] }, { cookieAuth: [] }]

const json = (schema: object) => ({ 'application/json': { schema } })

export const errorBody = json({
  type: 'object',
  properties: { error: { type: 'string' } },
})

const consoleKind = {
  type: 'string',
  enum: ['x32', 'xair', 'practice'],
  description:
    '`x32`: an X32 or M32 (OSC port 10023). `xair`: an X Air XR12/16/18 or MR18 (10024). `practice`: the built-in practice mixer, an offline X32 with a small band, for demos and tests.',
}

const status = {
  type: 'object',
  properties: {
    state: {
      type: 'string',
      enum: ['disconnected', 'connecting', 'connected', 'reconnecting'],
      description:
        '`reconnecting`: a console was chosen but does not answer `/info`; it is asked again every 3 s. Writes are refused until it answers.',
    },
    console: {
      type: ['object', 'null'],
      properties: {
        kind: consoleKind,
        host: { type: 'string' },
        port: { type: 'integer' },
        model: { type: 'string', example: 'XR18' },
        name: { type: 'string' },
        firmware: { type: 'string', example: '1.26' },
      },
    },
    error: {
      type: ['string', 'null'],
      enum: ['no_answer', 'connect_failed', null],
    },
  },
}

const strip = {
  type: 'object',
  properties: {
    id: {
      type: 'string',
      example: 'ch/01',
      description:
        "The console's own path: `ch/01`, `bus/01` (X32) or `bus/1` (X Air), `main/st` (X32) or `lr` (X Air).",
    },
    kind: { type: 'string', enum: ['channel', 'bus', 'main'] },
    number: { type: 'integer', description: '1-based; 0 for the main mix.' },
    name: { type: 'string' },
    color: { type: 'string', example: 'RD' },
    on: { type: 'boolean', description: 'false: muted.' },
    level: { type: 'number', description: 'The fader in dB; -90 is -∞.' },
  },
}

const target = {
  oneOf: [
    {
      type: 'object',
      properties: {
        kind: { const: 'channel' },
        number: { type: 'integer', minimum: 1 },
      },
      required: ['kind', 'number'],
    },
    {
      type: 'object',
      properties: {
        kind: { const: 'bus' },
        number: { type: 'integer', minimum: 1 },
      },
      required: ['kind', 'number'],
    },
    {
      type: 'object',
      properties: { kind: { const: 'main' } },
      required: ['kind'],
    },
    {
      type: 'object',
      description: "A channel's send into a bus.",
      properties: {
        kind: { const: 'send' },
        channel: { type: 'integer', minimum: 1 },
        bus: { type: 'integer', minimum: 1 },
      },
      required: ['kind', 'channel', 'bus'],
    },
  ],
}

export const mixValue = {
  type: 'object',
  properties: {
    target,
    param: {
      type: 'string',
      enum: ['on', 'level'],
      description:
        '`on`: the mute switch (false mutes); not on X Air sends, which have no switch. `level`: dB from -90 (-∞) to +10.',
    },
    value: { oneOf: [{ type: 'boolean' }, { type: 'number' }] },
  },
  required: ['target', 'param', 'value'],
}

const applyResult = {
  type: 'object',
  properties: {
    applied: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          change: mixValue,
          before: {
            oneOf: [{ type: 'boolean' }, { type: 'number' }],
            description: 'What the console had: what an undo writes back.',
          },
          after: {
            oneOf: [{ type: 'boolean' }, { type: 'number' }],
            description: 'What the console read back after the write.',
          },
        },
      },
    },
    failed: {
      type: ['object', 'null'],
      description:
        'The change the console did not take; the ones after it were not written.',
      properties: { change: mixValue, error: { type: 'string' } },
    },
  },
}

const discovered = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['x32', 'xair'] },
    host: { type: 'string', example: '192.168.1.50' },
    port: { type: 'integer', example: 10024 },
    model: { type: 'string', example: 'XR18' },
    name: { type: 'string' },
    firmware: { type: 'string' },
  },
}

export const mixingPaths = {
  '/api/mixing/status': {
    get: {
      tags: ['Mixing'],
      summary: "The mixer's connection",
      description:
        'Which console this computer uses and whether it answers. When it changes, pages receive `mixing_changed` (`what: status`) over the WebSocket and read it again. Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'The status',
          content: json({ type: 'object', properties: { data: status } }),
        },
      },
    },
  },
  '/api/mixing/state': {
    get: {
      tags: ['Mixing'],
      summary: "The console's strips",
      description:
        "Every input channel, mix bus and the main mix: name, colour, mute and fader, as the console last reported them. The console's own changes (on the desk, in X32-Edit or X Air Edit) are followed through /xremote; when a strip changes, pages receive `mixing_changed` (`what: strips`) over the WebSocket and read it again. Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'The strips',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  channels: { type: 'array', items: strip },
                  buses: { type: 'array', items: strip },
                  main: strip,
                },
              },
            },
          }),
        },
        '409': {
          description: 'The mixer is not connected',
          content: errorBody,
        },
      },
    },
  },
  '/api/mixing/apply': {
    post: {
      tags: ['Mixing'],
      summary: 'Change the mix',
      description:
        'Writes typed mix values to the console, in order, each read back. All are checked first: a channel or bus the console lacks, or a level out of range, refuses the request (400) and writes nothing. There is no raw OSC. Each applied value returns what the console had before, for an undo. Needs `mixing.control`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: { changes: { type: 'array', items: mixValue } },
          required: ['changes'],
          example: {
            changes: [
              {
                target: { kind: 'channel', number: 3 },
                param: 'on',
                value: false,
              },
              {
                target: { kind: 'send', channel: 1, bus: 5 },
                param: 'level',
                value: -10,
              },
            ],
          },
        }),
      },
      responses: {
        '200': {
          description: 'Every change was applied',
          content: json({ type: 'object', properties: { data: applyResult } }),
        },
        '400': {
          description: 'A change the console cannot take',
          content: errorBody,
        },
        '409': {
          description: 'The mixer is not connected',
          content: errorBody,
        },
        '502': {
          description:
            'The console did not take a change: `failed` says which; `applied` lists those written before it',
          content: json({ type: 'object', properties: { data: applyResult } }),
        },
      },
    },
  },
  '/api/mixing/discover': {
    post: {
      tags: ['Mixing'],
      summary: 'Find consoles',
      description:
        'Asks `/xinfo` on the OSC ports (X32 10023, X Air 10024) on every network this computer is on, and lists the consoles that answer within 1.5 s. With `host`, asks only that address (and only `port`, when given): checking an address the user typed. Needs `mixing.setup`.',
      security,
      requestBody: {
        required: false,
        content: json({
          type: 'object',
          properties: {
            host: { type: 'string', example: '192.168.1.50' },
            port: { type: 'integer', example: 10024 },
          },
        }),
      },
      responses: {
        '200': {
          description: 'The consoles that answered',
          content: json({
            type: 'object',
            properties: { data: { type: 'array', items: discovered } },
          }),
        },
      },
    },
  },
  '/api/mixing/connect': {
    post: {
      tags: ['Mixing'],
      summary: 'Connect the mixer',
      description:
        "Connects this computer's console, remembers it (it connects again when the app starts), reads its strips and follows its changes. A console that does not answer is kept and retried (`reconnecting`, error `no_answer`). Needs `mixing.setup`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            kind: consoleKind,
            host: {
              type: 'string',
              description: 'Not for `practice`.',
              example: '192.168.1.50',
            },
            port: {
              type: 'integer',
              description: 'Defaults to 10023 (x32) or 10024 (xair).',
            },
          },
          required: ['kind'],
        }),
      },
      responses: {
        '200': {
          description: 'The status after connecting',
          content: json({ type: 'object', properties: { data: status } }),
        },
        '400': { description: 'Not a console address', content: errorBody },
      },
    },
  },
  '/api/mixing/disconnect': {
    post: {
      tags: ['Mixing'],
      summary: 'Disconnect the mixer',
      description:
        'Stops talking to the console and forgets it, so it does not connect at the next start. The console keeps its sound. Needs `mixing.setup`.',
      security,
      responses: {
        '200': {
          description: 'Disconnected',
          content: json({ type: 'object', properties: { data: status } }),
        },
      },
    },
  },
}
