import { errorBody, json, mixerTag, mixValue, security } from './mixing-schemas'

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const type = {
  type: 'string',
  enum: ['mixer', 'scenes', 'presentations', 'screens', 'background'],
}

const problem = {
  type: 'object',
  description:
    'What keeps it from doing what it says: `clash` (another automation sets the same values at the same moment: the newer one wins), `lostScene`, `lostSong`, `lostMixer` (no longer in Church Hub), `otherScenes` (the same content is set to other scenes too: only the first is used).',
  properties: { kind: { type: 'string' } },
}

const trigger = {
  description:
    '`always`: the normal mix, under every other automation. `scene`: while one of these OBS scenes is on air. `song`: while one of these songs is on screen. When several set the same value, a song wins over a scene, a scene over `always`, and of two alike the newer.',
  oneOf: [
    { type: 'object', properties: { kind: { const: 'always' } } },
    {
      type: 'object',
      properties: {
        kind: { const: 'scene' },
        scenes: { type: 'array', items: { type: 'string' } },
      },
    },
    {
      type: 'object',
      properties: {
        kind: { const: 'song' },
        songIds: { type: 'array', items: { type: 'integer' } },
      },
    },
  ],
}

const mixer = {
  type: ['object', 'null'],
  description: 'The console it is for; null: whichever is connected.',
  properties: { kind: { const: 'console' }, id: { type: 'string' } },
}

const mixerInput = {
  type: 'object',
  properties: {
    trigger,
    mixer,
    values: { type: 'array', items: mixValue },
    atEnd: {
      type: 'string',
      enum: ['restore', 'leave'],
      description:
        '`restore`: once its scene or song ends, what it set goes back, but for what someone moved meanwhile.',
    },
    enabled: { type: 'boolean' },
  },
  required: ['trigger', 'values', 'atEnd', 'enabled'],
  example: {
    trigger: { kind: 'scene', scenes: ['Predica'] },
    mixer: null,
    values: [
      { target: { kind: 'channel', number: 7 }, param: 'on', value: false },
      { target: { kind: 'channel', number: 1 }, param: 'level', value: 0 },
    ],
    atEnd: 'restore',
    enabled: false,
  },
}

const mixerAutomation = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    ...mixerInput.properties,
    updatedAt: { type: 'integer', description: 'Unix ms' },
  },
}

const item = {
  type: 'object',
  properties: {
    key: {
      type: 'string',
      description: 'Its kind, and its id when there are several: `mixer:12`.',
    },
    type,
    what: {
      type: 'object',
      description:
        'What it does, by `kind`, with the names its sentence needs. `mixer`: the whole automation, its mixer and songs by name.',
      properties: { kind: { type: 'string' } },
    },
    enabled: { type: 'boolean' },
    paused: {
      type: 'boolean',
      description: 'Its group is paused, and it with it.',
    },
    canChange: { type: 'boolean' },
    problems: { type: 'array', items: problem },
    lastRunAt: { type: ['integer', 'null'], description: 'Unix ms' },
  },
}

const state = {
  type: 'object',
  properties: {
    items: { type: 'array', items: item },
    paused: { type: 'array', items: type },
    canPause: { type: 'array', items: type },
    trying: {
      type: ['object', 'null'],
      description: 'The mixer automation being tried now.',
      properties: { mixer, endsAt: { type: 'integer' } },
    },
  },
}

const run = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    type,
    automations: { type: 'array', items: { type: 'string' } },
    cause: { type: 'object', properties: { kind: { type: 'string' } } },
    result: {
      type: 'object',
      description:
        'What it did, by `kind`. `mixer`: each value before and after, and those left as someone moved them.',
      properties: { kind: { type: 'string' } },
    },
    changeGroup: {
      type: ['string', 'null'],
      description:
        'The change group an undo takes back; null: nothing to undo.',
    },
    at: { type: 'integer', description: 'Unix ms' },
  },
}

const preview = {
  type: 'object',
  properties: {
    mixer: mixerTag,
    values: {
      type: 'array',
      description: 'The values this mixer has; the others are left out.',
      items: {
        type: 'object',
        properties: {
          target: mixValue.properties.target,
          param: mixValue.properties.param,
          before: { type: ['boolean', 'number', 'string', 'null'] },
          after: { type: ['boolean', 'number', 'string'] },
          changes: { type: 'boolean' },
        },
      },
    },
  },
}

const valuesBody = {
  required: true,
  content: json({
    type: 'object',
    properties: { mixer, values: mixerInput.properties.values },
    required: ['values'],
  }),
}

const badRequest = { description: 'A bad value', content: errorBody }
const forbidden = {
  description: 'This person may not, or an agent asked',
  content: errorBody,
}
const missing = { description: 'No such automation', content: errorBody }
const notConnected = {
  description: 'The mixer is not connected',
  content: errorBody,
}
const idPath = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer' },
}

const PEOPLE_ONLY =
  'Needs `mixing.control`; an agent on this computer is refused: only a person changes automations.'

export const automationsPaths = {
  '/api/automations': {
    get: {
      tags: ['Automations'],
      summary: 'Everything Church Hub does by itself',
      description:
        'Every automation this person may see, of every kind. Each kind is kept where its own settings are; this lists them together. When one changes or does something, pages receive `automations_changed`.',
      security,
      responses: {
        '200': { description: 'The automations', content: data(state) },
      },
    },
  },
  '/api/automations/items/{key}': {
    put: {
      tags: ['Automations'],
      summary: 'Turn an automation on or off',
      description:
        'Any kind, by its key (URL-encoded). Needs what changing it in its own settings needs; backups and the library sync only from the computer Church Hub runs on.',
      security,
      parameters: [
        { name: 'key', in: 'path', required: true, schema: { type: 'string' } },
      ],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: { enabled: { type: 'boolean' } },
          required: ['enabled'],
        }),
      },
      responses: {
        '200': { description: 'The automations now', content: data(state) },
        '403': forbidden,
        '404': missing,
      },
    },
  },
  '/api/automations/paused': {
    put: {
      tags: ['Automations'],
      summary: 'Pause groups of automations, or let them go on',
      description:
        'Paused, none of a group’s automations does anything on this computer, and each keeps its own switch. YouTube, the livestream’s upload, the sync and what answers a person’s own press (a chosen verse, the music’s fade) go on. Going on, the mixer catches up with the scene and song of now.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            types: { type: 'array', items: type },
            paused: { type: 'boolean' },
          },
          required: ['types', 'paused'],
        }),
      },
      responses: {
        '200': { description: 'The automations now', content: data(state) },
        '400': badRequest,
        '403': forbidden,
      },
    },
  },
  '/api/automations/gate': {
    get: {
      tags: ['Automations'],
      summary: 'What is paused or switched off on this computer',
      description:
        'The paused groups and the keys switched off in Automations, for the settings that show the same automations.',
      security,
      responses: {
        '200': {
          description: 'The groups and keys',
          content: data({
            type: 'object',
            properties: {
              paused: { type: 'array', items: type },
              off: { type: 'array', items: { type: 'string' } },
            },
          }),
        },
      },
    },
  },
  '/api/automations/runs': {
    get: {
      tags: ['Automations'],
      summary: 'What the automations did',
      description:
        'The newest first, of the kinds this person may see. The last 2000 are kept.',
      security,
      parameters: [
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', default: 50, maximum: 200 },
        },
        {
          name: 'before',
          in: 'query',
          description: 'The `next` of the page before.',
          schema: { type: 'integer' },
        },
      ],
      responses: {
        '200': {
          description: 'A page of the history',
          content: data({
            type: 'object',
            properties: {
              runs: { type: 'array', items: run },
              next: { type: ['integer', 'null'] },
            },
          }),
        },
      },
    },
  },
  '/api/automations/runs/{id}/undo': {
    post: {
      tags: ['Automations'],
      summary: 'Take back what the automations changed on the mixer',
      description: `But for what someone moved since; it isn’t set again until its scene or song comes on another time. ${PEOPLE_ONLY}`,
      security,
      parameters: [idPath],
      responses: {
        '200': { description: 'What was taken back' },
        '403': forbidden,
        '409': { description: 'Nothing to undo', content: errorBody },
      },
    },
  },
  '/api/automations/mixer': {
    post: {
      tags: ['Automations'],
      summary: 'Make a mixer automation',
      description: `While its scene or song is on, the mixer has these values; what a hand moves meanwhile stays. The mixer’s setup (routing, +48V, its own settings) is refused. ${PEOPLE_ONLY}`,
      security,
      requestBody: { required: true, content: json(mixerInput) },
      responses: {
        '200': { description: 'Saved', content: data(mixerAutomation) },
        '400': badRequest,
        '403': forbidden,
        '404': { description: 'No such song or mixer', content: errorBody },
      },
    },
  },
  '/api/automations/mixer/{id}': {
    put: {
      tags: ['Automations'],
      summary: 'Change a mixer automation',
      description: `When its scene or song is on now, the mixer follows at once. ${PEOPLE_ONLY}`,
      security,
      parameters: [idPath],
      requestBody: { required: true, content: json(mixerInput) },
      responses: {
        '200': { description: 'Saved', content: data(mixerAutomation) },
        '400': badRequest,
        '403': forbidden,
        '404': missing,
      },
    },
    delete: {
      tags: ['Automations'],
      summary: 'Remove a mixer automation',
      description: `What it set now goes back, but for what someone moved. ${PEOPLE_ONLY}`,
      security,
      parameters: [idPath],
      responses: {
        '200': { description: 'Removed' },
        '403': forbidden,
        '404': missing,
      },
    },
  },
  '/api/automations/mixer/preview': {
    post: {
      tags: ['Automations'],
      summary: 'What these values would change on the mixer',
      description: 'Nothing is written. Needs `mixing.control`.',
      security,
      requestBody: valuesBody,
      responses: {
        '200': { description: 'The differences', content: data(preview) },
        '400': badRequest,
        '409': notConnected,
      },
    },
  },
  '/api/automations/mixer/try': {
    post: {
      tags: ['Automations'],
      summary: 'Try these values for 30 seconds',
      description: `Then the mixer goes back by itself, but for what someone moved; a scene or song that comes on puts it back first. One try at a time. ${PEOPLE_ONLY}`,
      security,
      requestBody: valuesBody,
      responses: {
        '200': {
          description: 'What it changed, and when it ends',
          content: data({
            type: 'object',
            properties: {
              ...preview.properties,
              endsAt: { type: 'integer', description: 'Unix ms' },
            },
          }),
        },
        '400': badRequest,
        '403': forbidden,
        '409': notConnected,
      },
    },
    delete: {
      tags: ['Automations'],
      summary: 'End the try now',
      description: `The mixer goes back as it was. ${PEOPLE_ONLY}`,
      security,
      responses: { '200': { description: 'Ended' }, '403': forbidden },
    },
  },
}
