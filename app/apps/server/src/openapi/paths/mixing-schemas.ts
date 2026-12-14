export const security = [{ bearerAuth: [] }, { cookieAuth: [] }]

export const json = (schema: object) => ({
  'application/json': { schema },
})

export const errorBody = json({
  type: 'object',
  properties: { error: { type: 'string' } },
})

export const target = {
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
    {
      type: 'object',
      description:
        'A setting of the whole console (a DCA, a mute group, an effect, routing): its `param` is the full path.',
      properties: { kind: { const: 'console' } },
      required: ['kind'],
    },
  ],
}

export const mixValue = {
  type: 'object',
  properties: {
    target,
    param: {
      type: 'string',
      examples: ['on', 'level', 'mix/pan', 'eq/1/g', 'dyn/thr', 'dca/1/fader'],
      description:
        "`on`: the mute switch (false mutes); not on X Air sends, which have no switch. `level`: dB from -90 (-∞) to +10. Any other setting of the console's parameter table is its path under the strip (`mix/pan`, `preamp/hpf`, `eq/1/g`, `gate/thr`, `dyn/ratio`), or from the root for the `console` target (`dca/1/fader`, `config/mute/1`, `fx/1/par/01`); its value is in the table's units (dB, Hz, ms, %) or a choice (`ON`, `LCut`), checked against the table. The console's status, preferences and commands (`/-stat`, `/-prefs`, `/-action`, `/-snap`) are not settings.",
    },
    value: {
      oneOf: [{ type: 'boolean' }, { type: 'number' }, { type: 'string' }],
    },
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
  enum: ['locked', 'protected', 'step_too_large', 'rate_limited', null],
  description:
    "Why automation or the assistant did not write it: `locked` (the operator holds the parameter), `protected` (it would mute or lower the main mix or the preacher's channel), `step_too_large` (a level moved more than the step limit at once), `rate_limited` (the parameter written too often, or an AI change set too soon after the last).",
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
        '`operator`: a person in Church Hub. `console`: someone on the console itself or in another app (X32-Edit, X Air Edit), one change per knob turn. `automation`: the default mix and its overrides. `undo`: an undo. `ai`: the assistant.',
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
    user: {
      type: ['object', 'null'],
      description:
        'The person who made it in Church Hub; null for automation and the console.',
      properties: {
        id: { type: 'integer' },
        name: { type: ['string', 'null'] },
      },
    },
    at: { type: 'integer', description: 'Unix time in ms.' },
  },
}

export const trackedResult = {
  type: 'object',
  properties: {
    groupId: { type: 'string' },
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
  },
}
