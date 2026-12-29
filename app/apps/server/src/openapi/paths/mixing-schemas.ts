export const security = [{ bearerAuth: [] }, { cookieAuth: [] }]

export const json = (schema: object) => ({
  'application/json': { schema },
})

export const errorBody = json({
  type: 'object',
  properties: {
    error: { type: 'string' },
    source: {
      type: 'string',
      enum: ['audio'],
      description:
        'Set when the audio process refused it; then `error` is worded for people.',
    },
    data: {
      type: 'object',
      properties: {
        text: {
          type: 'object',
          description:
            "What the app shows a person, in its language: a message key in the client's `mixing` namespace under `plan.` and its params (`{ key, params }`). Set on the refusals a person can meet in the app; `error` stays English, for agents.",
          properties: {
            key: { type: 'string' },
            params: { type: 'object', additionalProperties: true },
          },
          required: ['key'],
        },
      },
    },
  },
})

const numbered = (kinds: string[], description: string) => ({
  type: 'object',
  description,
  properties: {
    kind: { type: 'string', enum: kinds },
    number: { type: 'integer', minimum: 0 },
  },
  required: ['kind', 'number'],
})

export const target = {
  oneOf: [
    numbered(
      [
        'channel',
        'auxin',
        'fxreturn',
        'bus',
        'fxsend',
        'matrix',
        'extramain',
        'dca',
      ],
      'A strip, 1-based. X32: 32 channels, 8 aux ins, 8 FX returns, 16 buses, 6 matrices, 8 DCAs. X Air: 16 channels, 1 aux in, 4 FX returns, 6 buses, 4 FX sends, 4 DCAs. WING: 40 channels, 8 aux ins, 16 buses, 8 matrices, Main 2-4 (`extramain`), 16 DCAs.',
    ),
    {
      type: 'object',
      properties: { kind: { const: 'main' } },
      required: ['kind'],
    },
    {
      type: 'object',
      description:
        "A channel's send into a bus (X Air: buses 7-10 are its FX sends).",
      properties: {
        kind: { const: 'send' },
        channel: { type: 'integer', minimum: 1 },
        bus: { type: 'integer', minimum: 1 },
      },
      required: ['kind', 'channel', 'bus'],
    },
    numbered(['fx'], 'An effects rack slot: X32 1-8, X Air 1-4, WING 1-16.'),
    numbered(
      ['headamp'],
      "A preamp by the console's own number: X32 0-127, X Air 1-24, WING 1-24 local, 101-148, 201-248 and 301-348 on its stageboxes A, B and C.",
    ),
    {
      type: 'object',
      description:
        'Any other parameter of the console, by its OSC address in `param` (links, mute groups, routing).',
      properties: { kind: { const: 'console' } },
      required: ['kind'],
    },
    {
      type: 'object',
      description:
        "Host FX on the virtual mixer (logged changes only): a slot's chain, or one effect of it. Its params: `chain` (the chain as JSON), `bypass`, `param/<id>` (a built-in effect's), `plugin/<id>` (an installed plug-in's, in its units).",
      properties: {
        kind: { const: 'hostfx' },
        console: {
          type: 'string',
          description: 'The saved console the slot is routed on',
        },
        slot: { type: 'string' },
        effect: { type: 'string', description: 'Its id in the chain' },
        type: {
          type: 'string',
          description: 'The built-in effect or plug-in it is',
        },
        label: { type: 'string', example: 'Vox Chain · Vocal Plate' },
      },
      required: ['kind', 'console', 'slot', 'label'],
    },
  ],
}

export const mixParamValue = {
  oneOf: [{ type: 'boolean' }, { type: 'number' }, { type: 'string' }],
  description:
    "A switch (true is on; `on` true is unmuted), a number in the parameter's unit (dB, Hz, ms, %; a bitmap for groups), or one of its choices or a text.",
}

export const mixValue = {
  type: 'object',
  properties: {
    target,
    param: {
      type: 'string',
      example: 'eq/2/g',
      description:
        "`on` (the mute switch: false mutes; X Air sends have none), `level` (fader or send level, dB from -90 (-∞) to +10), `name`, `color`, or the parameter's path under the target as the console names it: `mix/pan`, `preamp/hpf`, `gate/thr`, `dyn/ratio`, `eq/2/g`, `insert/on`, `grp/dca`; an effect's `type` and `par/01`; a preamp's `gain` and `phantom`; `console`'s OSC address. GET /api/mixing/parameters lists them with their ranges.",
    },
    value: mixParamValue,
  },
  required: ['target', 'param', 'value'],
}

const mixScalarOrNull = {
  oneOf: [
    { type: 'boolean' },
    { type: 'number' },
    { type: 'string' },
    { type: 'null' },
  ],
}

export const skipReason = {
  type: ['string', 'null'],
  enum: ['protected', 'step_too_large', 'rate_limited', 'solo_loop', null],
  description:
    "Why automation or the assistant did not write it: `protected` (it would mute or lower the main mix or the preacher's channel), `step_too_large` (a level moved more than the step limit at once), `rate_limited` (the parameter written too often, or an AI change set too soon after the last), `solo_loop` (whoever wrote it: it would feed the console's solo loop back round or leave Listen deaf, and the call didn't confirm it).",
}

/** Which mixer (CH-324): a console by its saved id, or the virtual mixer. */
export const mixerTag = {
  type: ['object', 'null'],
  description:
    "The mixer it went to: the console (`kind: console`, its saved console's id and name) or Church Hub's virtual mixer (`kind: virtual`, id `virtual`). null when no console was chosen.",
  properties: {
    kind: { type: 'string', enum: ['console', 'virtual'] },
    id: { type: 'string' },
    name: {
      type: ['string', 'null'],
      description: 'null for a console since forgotten.',
    },
  },
}

export const namedSetting = {
  type: 'object',
  description:
    'Only for a numbered setting (`dyn/par/02`) of a WING: what the model its block held calls it.',
  properties: {
    name: { type: 'string', example: 'Gain' },
    unit: { type: 'string', example: 'dB', description: 'Empty for none.' },
  },
}

export const mixChange = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    groupId: {
      type: 'string',
      description:
        'Changes undone together (one override switch, one AI proposal).',
    },
    source: {
      type: 'string',
      enum: ['operator', 'console', 'automation', 'undo', 'ai'],
      description:
        '`operator`: a person in Church Hub. `console`: someone on the console itself or in another app (X32-Edit, X Air Edit), one change per knob turn. `automation`: the mixer’s automations. `undo`: an undo. `ai`: the assistant.',
    },
    reason: {
      type: ['string', 'null'],
      description: 'What it was for: a song, a scene, an AI request.',
    },
    change: mixValue,
    before: {
      ...mixScalarOrNull,
      description:
        'What the console had: what an undo writes back. null when not known (a send moved on the console before Church Hub read it).',
    },
    after: {
      ...mixScalarOrNull,
      description: 'What the console read back; null for a skipped change.',
    },
    setting: namedSetting,
    status: { type: 'string', enum: ['applied', 'skipped'] },
    skipReason,
    undoOf: {
      type: ['integer', 'null'],
      description: 'For an undo: the change it undid.',
    },
    undoneBy: {
      type: ['integer', 'null'],
      description: 'The undo that undid this change since, if one did.',
    },
    resetOf: {
      type: ['integer', 'null'],
      description:
        "A setting the console reset as an effect slot (X Air, WING) or a WING's gate, EQ or compressor took another model: the type change that reset it, from the old one's value to the new one's (null: the new one has no such setting). Undoing that change writes it back too; the app counts it on that change instead of listing it.",
    },
    needsSetup: {
      type: 'boolean',
      description:
        "Undoing it needs `mixing.setup`: the console's setup, or a mixer added, set up or removed. Only in the list of changes, and only when true.",
    },
    user: {
      type: ['object', 'null'],
      description:
        'The person who made it in Church Hub; null for automation and the console.',
      properties: {
        id: { type: 'integer' },
        name: { type: ['string', 'null'] },
      },
    },
    agent: {
      type: ['string', 'null'],
      example: 'Claude Code',
      description:
        'The agent that made it over MCP (`/api/mixing/mcp`); null for people, automation and the console.',
    },
    mixer: mixerTag,
    at: { type: 'integer', description: 'Unix time in ms.' },
  },
}

export const trackedResult = {
  type: 'object',
  properties: {
    groupId: { type: 'string' },
    mixer: mixerTag,
    applied: { type: 'array', items: mixChange },
    skipped: {
      type: 'array',
      items: mixChange,
      description: 'Logged too, each with its `skipReason`.',
    },
    failed: {
      type: ['object', 'null'],
      description:
        'The change the console did not take; the ones after it were not written.',
      properties: { change: mixValue, error: { type: 'string' } },
    },
    soloLoop: {
      type: 'object',
      description:
        "Only when the changes touched the console's solo loop: what was refused and why, and what is worth saying.",
      properties: {
        refused: { type: 'array', items: { type: 'string' } },
        warnings: { type: 'array', items: { type: 'string' } },
        confirmed: {
          type: 'boolean',
          description: 'The refused ones were written: the call confirmed it.',
        },
      },
    },
  },
}
