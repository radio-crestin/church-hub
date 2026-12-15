import {
  errorBody,
  json,
  mixValue,
  security,
  trackedResult,
} from './mixing-schemas'

const consoleKind = {
  type: 'string',
  enum: ['x32', 'xair', 'practice'],
  description:
    '`x32`: an X32 or M32 (OSC port 10023). `xair`: an X Air XR12/16/18 or MR18 (10024). `practice`: the demo mixer, an X32 simulated in the server (never on the network) with a church’s channels, for trying Mixing, the landing’s demo and tests.',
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
  '/api/mixing/settings': {
    get: {
      tags: ['Mixing'],
      summary: 'Settings of a part of the console',
      description:
        "Every setting under a path of the connected console, with what it is (its description, type, range and unit, from the console's parameter table), the mix parameter that sets it (`target` and `param`, as POST /api/mixing/apply and the mixes take it) and the value the console has now. Needs `mixing.view`.",
      security,
      parameters: [
        {
          name: 'prefix',
          in: 'query',
          required: true,
          schema: {
            type: 'string',
            examples: ['ch/01', 'bus/02', 'fx/1', 'dca'],
          },
          description:
            'A strip (`ch/01`, `bus/01`, `main/st`, `lr`), an effect (`fx/1`), the DCAs (`dca`), the mute groups (`config/mute`). At most 400 settings at once.',
        },
      ],
      responses: {
        '200': {
          description: 'The settings',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    target: mixValue.properties.target,
                    param: mixValue.properties.param,
                    address: { type: 'string', example: '/ch/01/eq/1/g' },
                    description: { type: 'string' },
                    type: {
                      type: 'object',
                      description:
                        '`kind`: string, enum (`values`), int (`min`, `max`), linf (`min`, `max`, `step`), logf (`min`, `max`, `steps`), level (`minDb`, `maxDb`) or bitmap (`bits`).',
                    },
                    unit: { type: 'string', example: 'dB' },
                    value: mixValue.properties.value,
                    access: {
                      type: 'string',
                      enum: ['mix', 'setup', 'confirm'],
                      description:
                        "Who may set it: `mix` with `mixing.control` (fader, mute, pan, EQ, dynamics, gate, sends, insert switch, DCAs, mute groups); `setup` with `mixing.setup` (the rest of the console); `confirm` with `mixing.setup` and `confirm: true` each time (routing, outputs, a strip's source, preamp gain, 48 V), never kept in a mix.",
                    },
                  },
                },
              },
            },
          }),
        },
        '400': { description: 'Not a path', content: errorBody },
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
        "A person's change: writes typed mix values to the console, in order, each read back, and logs each in Changes (source `operator`) under one group. Each parameter written is then held by the operator: automation and the assistant leave it alone until it is resumed (`/api/mixing/locks/resume`). All are checked first: a channel or bus the console lacks, a fader out of range, or a value of the wrong kind (a number setting takes only a finite number, held to its range; text only a text or choice setting) refuses the request (400) and writes nothing. There is no raw OSC. Needs `mixing.control`; a setting outside the mix families (`access` in GET /api/mixing/settings) also `mixing.setup`, and routing, outputs, preamp gain and 48 V also `confirm: true`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            changes: { type: 'array', items: mixValue },
            confirm: {
              type: 'boolean',
              description:
                'The person confirmed this write: needed for routing, outputs, preamp gain and 48 V.',
            },
          },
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
          content: json({
            type: 'object',
            properties: { data: trackedResult },
          }),
        },
        '400': {
          description: 'A change the console cannot take',
          content: errorBody,
        },
        '403': {
          description:
            'A setting outside the mix families needs `mixing.setup`',
          content: errorBody,
        },
        '409': {
          description:
            'The mixer is not connected, or (`code: confirm_required`) routing, outputs, preamp gain or 48 V without `confirm: true`',
          content: errorBody,
        },
        '502': {
          description:
            'The console did not take a change: `failed` says which; `applied` lists those written before it',
          content: json({
            type: 'object',
            properties: { data: trackedResult },
          }),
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
