import {
  errorBody,
  json,
  mixParamValue,
  mixValue,
  security,
  target,
  trackedResult,
} from './mixing-schemas'

const consoleKind = {
  type: 'string',
  enum: ['x32', 'xair', 'wing', 'practice'],
  description:
    '`x32`: an X32 or M32 (OSC port 10023). `xair`: an X Air XR12/16/18 or MR18 (10024). `wing`: a Behringer WING, WING Compact or WING Rack (2223, and its own protocol one port below). `practice`: the built-in practice mixer, an offline X32 with a small band, for demos and tests.',
}

const traits = {
  type: ['object', 'null'],
  description:
    'What the chosen console has that another may not, so a page shows only that; null with none chosen.',
  properties: {
    family: { type: 'string', enum: ['x32', 'xair', 'wing'] },
    effects: { type: 'integer', description: 'Effect slots.' },
    muteGroups: { type: 'integer' },
    sends: { type: 'integer', description: 'Bus and FX sends of a channel.' },
    extraMains: { type: 'integer', description: "A WING's Main 2-4." },
    outputs: {
      type: 'boolean',
      description: 'Its outputs are patched one by one.',
    },
    consoleMeters: { type: 'boolean' },
    preferences: { type: 'boolean' },
    ownScenes: {
      type: ['string', 'null'],
      enum: ['slots', 'show', null],
      description:
        'The scenes it keeps itself: 64 numbered slots (X Air) or those of an open show (WING).',
    },
    hostFx: { type: 'boolean' },
    roomMeasurement: { type: 'boolean' },
    consoleSetup: { type: 'boolean' },
  },
}

const status = {
  type: 'object',
  properties: {
    traits,
    state: {
      type: 'string',
      enum: [
        'disconnected',
        'connecting',
        'reading',
        'connected',
        'reconnecting',
      ],
      description:
        '`reading`: the console answers and its strips are being read; what was lost on the way is asked for again, so it is `connected` only once every strip is as the console has it. `reconnecting`: a console was chosen but does not answer `/info`; it is asked again every 3 s. Writes are refused until it answers.',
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
    noLevels: {
      type: 'boolean',
      description:
        'Only when true: the console refuses the connection its levels come over (a WING with its remote lock on). Its meters stay empty, and what is changed on it may not show while another app is connected to it.',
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
        "The console's own path: `ch/01`, `bus/01` (X32) or `bus/1` (X Air), `main/st` (X32), `lr` (X Air) or `main/1` (WING).",
    },
    kind: {
      type: 'string',
      enum: [
        'channel',
        'auxin',
        'fxreturn',
        'bus',
        'fxsend',
        'matrix',
        'extramain',
        'dca',
        'main',
      ],
    },
    number: {
      type: 'integer',
      description: '1-based; 0 for the main mix. `extramain`: 2-4 of a WING.',
    },
    name: { type: 'string' },
    color: {
      type: 'string',
      example: 'RD',
      description:
        "The console's own name of it: X32 and X Air OFF, RD, GN… (…i inverted), WING Indigo, Blue, Teal….",
    },
    on: { type: 'boolean', description: 'false: muted.' },
    level: { type: 'number', description: 'The fader in dB; -90 is -∞.' },
    pan: {
      type: ['number', 'null'],
      description: '-100 (left) to 100 (right); null on a DCA.',
    },
    dcas: {
      type: 'array',
      items: { type: 'integer' },
      description: 'The DCA groups it belongs to, 1-based.',
    },
    muteGroups: {
      type: 'array',
      items: { type: 'integer' },
      description: 'The mute groups it belongs to, 1-based; empty on a DCA.',
    },
  },
}

const parameterType = {
  type: 'object',
  description:
    '`kind`: `enum` (with `values`), `string`, `int` (`min`, `max`), `linf` (linear, `min`, `max`, `step`), `logf` (logarithmic: frequencies, times; `min`, `max`, `steps`), `level` (dB, `minDb`, `maxDb`) or `bitmap` (`bits`: group membership).',
  properties: { kind: { type: 'string' } },
  additionalProperties: true,
}

const paramInfo = {
  type: 'object',
  properties: {
    target,
    param: { type: 'string', example: 'gate/thr' },
    address: { type: 'string', example: '/ch/01/gate/thr' },
    description: { type: 'string', example: 'Channel 1 gate threshold' },
    type: parameterType,
    unit: { type: ['string', 'null'], example: 'dB' },
    readonly: { type: 'boolean' },
    setup: {
      type: 'boolean',
      description:
        "The console's setup (routing, +48V, its own settings), not its sound: only `mixing.setup` writes it, and no automation does.",
    },
    value: {
      oneOf: [mixParamValue, { type: 'null' }],
      description: 'null when the console did not answer for it.',
    },
  },
}

const soloLoop = {
  type: 'object',
  description:
    "The console's solo loop: its Phones out cabled back into one or two of its inputs, so Listen hears what is soloed. Those channels are kept muted and in no mix.",
  required: ['channels'],
  properties: {
    channels: {
      type: 'array',
      items: { type: 'integer', minimum: 1 },
      minItems: 1,
      maxItems: 2,
      example: [15, 16],
    },
    offsetDb: {
      type: 'number',
      description: "What the loop reads against the console's meter (dB)",
    },
    note: { type: 'string', maxLength: 300 },
  },
}

const savedConsole = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string', example: 'Main hall X32' },
    kind: consoleKind,
    host: { type: 'string', example: '192.168.1.50' },
    port: { type: 'integer', example: 10023 },
    roomId: {
      type: 'string',
      description:
        'The room this console mixes in (Mixer › Room; room_update with `active: true` chooses it). Absent: the first room.',
    },
    soloLoop,
  },
}

const consoleInput = {
  type: 'object',
  properties: {
    name: { type: 'string', example: 'Main hall X32' },
    kind: consoleKind,
    host: { type: 'string', description: 'Not for `practice`.' },
    port: {
      type: 'integer',
      description: 'Defaults to 10023 (x32) or 10024 (xair).',
    },
    soloLoop: {
      ...soloLoop,
      nullable: true,
      description: `${soloLoop.description} On a change: null removes it, left out keeps it.`,
    },
  },
  required: ['kind'],
}

const consoleId = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
}

const discovered = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['x32', 'xair', 'wing'] },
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
        "Every strip: input channels, aux ins and FX returns (`returns`), mix buses, X Air's FX sends, X32's and WING's matrices, a WING's Main 2-4 (`extraMains`), DCAs and the main mix, each with its name, colour, mute, fader, pan and DCA groups, as the console last reported them. The console's own changes (on the desk, in X32-Edit, X Air Edit or WING Edit) are followed; when a strip changes, pages receive `mixing_changed` (`what: strips`) over the WebSocket and read it again. Needs `mixing.view`.",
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
                  returns: { type: 'array', items: strip },
                  buses: { type: 'array', items: strip },
                  fxSends: { type: 'array', items: strip },
                  matrices: { type: 'array', items: strip },
                  extraMains: { type: 'array', items: strip },
                  dcas: { type: 'array', items: strip },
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
        "A person's change: writes typed mix values to the console, in order, each read back, and logs each in Changes (source `operator`) under one group. All are checked first against the console's parameters: a strip or parameter the console lacks, or a value out of its range, refuses the request (400) and writes nothing. A drag (`gesture`) sends each move with the same id and `end: false`, then `end: true` on release: every move reaches the console at once, and the drag is logged as one change (from the value before it to the last), undone in one step; a drag left 1.5 s ends by itself. Like every Mixing write, it answers with the change groups it logged in the `X-Church-Hub-Change-Groups` header. Needs `mixing.control`, and `mixing.setup` too for the console's setup (routing, +48V, its own settings and preferences `/-prefs/*`; a mute group `/config/mute/N` is mixing).",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            changes: { type: 'array', items: mixValue },
            gesture: {
              type: 'object',
              properties: {
                id: {
                  type: 'string',
                  description: 'The same for every move of one drag.',
                },
                end: { type: 'boolean', description: 'true on release.' },
              },
              required: ['id', 'end'],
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
            "A change to the console's setup (routing, +48V, its own settings) without `mixing.setup`",
          content: errorBody,
        },
        '409': {
          description: 'The mixer is not connected',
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
        "Asks `/xinfo` on the OSC ports (X32 10023, X Air 10024) and `WING?` on a WING's (2222) on every network this computer is on, and lists the consoles that answer within 1.5 s. With `host`, asks only that address (and only `port`, when given): checking an address the user typed. Needs `mixing.setup`.",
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
        "Connects this computer's console, saves it in the consoles (under `name`, when new) and remembers it (it connects again when the app starts), reads its strips and follows its changes. A console that does not answer is kept and retried (`reconnecting`, error `no_answer`). Needs `mixing.setup`.",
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
            name: { type: 'string', example: 'Main hall X32' },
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
        'Stops talking to the console, so it does not connect at the next start; it stays in the saved consoles. The console keeps its sound. Needs `mixing.setup`.',
      security,
      responses: {
        '200': {
          description: 'Disconnected',
          content: json({ type: 'object', properties: { data: status } }),
        },
      },
    },
  },
  '/api/mixing/params': {
    get: {
      tags: ['Mixing'],
      summary: "A target's parameters",
      description:
        "Every parameter of a strip (a channel's with its sends and its preamp's gain and phantom power), an effect, a send or a preamp, with its type, range, unit and what the console has now: what the Detail pane's device chain shows (gate, EQ, compressor, insert, sends). Values the console reported are known; the rest are read in one scene read. When some change, pages receive `mixing_changed` (`what: params`, `targets`: their keys) and read again the one they show. `target=console` reads the console's own parameters instead (routing, links, mute groups, preferences, snapshot slots), by `section`. Needs `mixing.view`.",
      security,
      parameters: [
        {
          name: 'target',
          in: 'query',
          required: true,
          description:
            'The target key: `channel:3`, `bus:2`, `main`, `dca:1`, `fx:1`, `send:1:5`, `headamp:0`, or `console` with `section`.',
          schema: { type: 'string' },
        },
        {
          name: 'section',
          in: 'query',
          required: false,
          description:
            'With `target=console`, one or more address prefixes to read, repeated: `routing`, `config/mute`, `-prefs`, `-snap`. Each parameter comes as a `console` target whose `param` is its address.',
          schema: { type: 'array', items: { type: 'string' } },
          style: 'form',
          explode: true,
        },
      ],
      responses: {
        '200': {
          description: 'The parameters',
          content: json({
            type: 'object',
            properties: { data: { type: 'array', items: paramInfo } },
          }),
        },
        '400': {
          description: 'Not a target of this console',
          content: errorBody,
        },
        '409': {
          description: 'The mixer is not connected',
          content: errorBody,
        },
      },
    },
  },
  '/api/mixing/parameters': {
    get: {
      tags: ['Mixing'],
      summary: "The console's parameters",
      description:
        'Every parameter the connected console has (address, description, type and range, unit, section), or those under `section` only (`ch/01`, `ch/01/eq`, `fx`). Needs `mixing.view`.',
      security,
      parameters: [
        {
          name: 'section',
          in: 'query',
          required: false,
          schema: { type: 'string', example: 'ch/01/eq' },
        },
      ],
      responses: {
        '200': {
          description: 'The parameters',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    address: { type: 'string' },
                    description: { type: 'string' },
                    type: parameterType,
                    unit: { type: 'string' },
                    section: { type: 'string' },
                    readonly: { type: 'boolean' },
                  },
                },
              },
            },
          }),
        },
        '400': { description: 'No console chosen', content: errorBody },
      },
    },
  },
  '/api/mixing/consoles': {
    get: {
      tags: ['Mixing'],
      summary: 'The saved consoles',
      description:
        "The consoles this computer knows (Settings › Mixing › Devices), which one is chosen (`active`), and the connection's status. One console is connected at a time. When the list changes, pages receive `mixing_changed` (`what: consoles`). Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'The consoles',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  consoles: {
                    type: 'array',
                    items: {
                      allOf: [
                        savedConsole,
                        {
                          type: 'object',
                          properties: { active: { type: 'boolean' } },
                        },
                      ],
                    },
                  },
                  status,
                },
              },
            },
          }),
        },
      },
    },
    post: {
      tags: ['Mixing'],
      summary: 'Save a console',
      description:
        'Saves a console by its address, without connecting it. Needs `mixing.setup`.',
      security,
      requestBody: { required: true, content: json(consoleInput) },
      responses: {
        '201': {
          description: 'Saved',
          content: json({ type: 'object', properties: { data: savedConsole } }),
        },
        '400': { description: 'Not a console address', content: errorBody },
      },
    },
  },
  '/api/mixing/consoles/{id}': {
    put: {
      tags: ['Mixing'],
      summary: 'Change a saved console',
      description:
        'Renames a saved console or changes its address. Needs `mixing.setup`.',
      security,
      parameters: [consoleId],
      requestBody: { required: true, content: json(consoleInput) },
      responses: {
        '200': {
          description: 'Saved',
          content: json({ type: 'object', properties: { data: savedConsole } }),
        },
        '400': {
          description: 'No such console, or not an address',
          content: errorBody,
        },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Forget a saved console',
      description:
        'Forgets a saved console, disconnecting it first when it is the chosen one. Needs `mixing.setup`.',
      security,
      parameters: [consoleId],
      responses: {
        '200': {
          description: 'Forgotten',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: { removed: { type: 'boolean', const: true } },
                  },
                },
              },
            },
          },
        },
        '400': { description: 'No such console', content: errorBody },
      },
    },
  },
  '/api/mixing/consoles/{id}/connect': {
    post: {
      tags: ['Mixing'],
      summary: 'Connect a saved console',
      description:
        'Connects this saved console instead of the current one; it connects again at the next start. Needs `mixing.setup`.',
      security,
      parameters: [consoleId],
      responses: {
        '200': {
          description: 'The status after connecting',
          content: json({ type: 'object', properties: { data: status } }),
        },
        '400': { description: 'No such console', content: errorBody },
      },
    },
  },
}
