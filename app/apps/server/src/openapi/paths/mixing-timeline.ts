import {
  errorBody,
  json,
  mixParamValue,
  security,
  target,
  trackedResult,
} from './mixing-schemas'

const id = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer' },
}
const dataOf = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const scene = {
  type: 'object',
  description:
    'A whole scene of the console, without its lines: a snapshot (taken, captured, imported) or a console backup (on connect, on demand).',
  properties: {
    id: { type: 'integer' },
    kind: { type: 'string', enum: ['snapshot', 'backup'] },
    origin: {
      type: 'string',
      enum: ['manual', 'capture', 'connect', 'import'],
      description:
        '`capture`: Capture in the Changes view; `connect`: made when the console connected (the newest 20 per console are kept, and none twice alike).',
    },
    consoleId: {
      type: ['string', 'null'],
      description: 'The saved console it was read from (Setup › Consoles).',
    },
    family: { type: 'string', enum: ['x32', 'xair'] },
    name: {
      type: 'string',
      description: 'Empty: the app names it by when and how it was made.',
    },
    nodeCount: { type: 'integer' },
    createdAt: { type: 'integer', description: 'Unix time in ms.' },
    updatedAt: { type: 'integer', description: 'Unix time in ms.' },
  },
}

const diffEntry = {
  type: 'object',
  description:
    "One parameter that differs, by the change log's names, from `before` to `after`.",
  properties: {
    target,
    param: { type: 'string', example: 'level' },
    address: {
      type: 'string',
      example: '/ch/01/mix/fader',
      description: "The console's address (scene diffs only).",
    },
    before: { oneOf: [mixParamValue, { type: 'null' }] },
    after: { oneOf: [mixParamValue, { type: 'null' }] },
    count: {
      type: 'integer',
      description: 'How many logged changes it took (1 for scenes).',
    },
  },
}

const restoreResult = {
  type: 'object',
  properties: {
    planned: {
      type: 'array',
      items: diffEntry,
      description: 'What differs from now, as it is (or would be) written.',
    },
    groupId: {
      type: ['string', 'null'],
      description:
        'The change group it was written as: undo it as one. Null on a dry run or with nothing to write.',
    },
    applied: { type: 'integer' },
    skipped: { type: 'integer' },
    failed: {
      type: ['object', 'null'],
      properties: { address: { type: 'string' }, error: { type: 'string' } },
    },
  },
}

const locator = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', example: 'Sermon' },
    at: { type: 'integer', description: 'The moment it marks (Unix ms).' },
  },
}

const watchStatus = {
  type: 'object',
  properties: {
    watched: {
      type: 'boolean',
      description:
        "Someone watches: the console's own moves are logged and streamed.",
    },
    timelines: {
      type: 'integer',
      description: 'Pages with the Changes view open (`mixing_watch`).',
    },
    leases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          holder: { type: 'string' },
          expiresAt: { type: 'integer' },
        },
      },
    },
  },
}

const nameBody = (required: boolean, extra: object = {}) => ({
  required,
  content: json({
    type: 'object',
    properties: { name: { type: 'string', maxLength: 120 }, ...extra },
  }),
})

const notConnected = {
  description: 'The mixer is not connected',
  content: errorBody,
}

export const changeFilterParameters = [
  {
    name: 'source',
    in: 'query',
    description:
      'Comma-separated: `operator`, `console`, `automation`, `undo`, `ai`.',
    schema: { type: 'string' },
  },
  {
    name: 'target',
    in: 'query',
    description:
      "Comma-separated strip keys (`channel:3`, `bus:1`, `main`): their parameters, and a channel's sends.",
    schema: { type: 'string' },
  },
  {
    name: 'since',
    in: 'query',
    description: 'Unix ms, inclusive.',
    schema: { type: 'integer' },
  },
  {
    name: 'until',
    in: 'query',
    description: 'Unix ms, inclusive.',
    schema: { type: 'integer' },
  },
  {
    name: 'group',
    in: 'query',
    description: 'One change group (one restore, one agent run, one drag).',
    schema: { type: 'string' },
  },
  {
    name: 'ids',
    in: 'query',
    description: 'Comma-separated change ids.',
    schema: { type: 'string' },
  },
]

export const mixingTimelinePaths = {
  '/api/mixing/changes/diff': {
    get: {
      tags: ['Mixing'],
      summary: 'Diff the changes between two moments',
      description:
        'What the changes within the filter did in the end, per parameter: before the first → after the last, and how many changes it took. Two moments (`since`, `until`), a moment against now (`since`), a group or chosen changes. Needs `mixing.view`.',
      security,
      parameters: changeFilterParameters,
      responses: {
        '200': {
          description: 'The net changes',
          content: dataOf({ type: 'array', items: diffEntry }),
        },
        '400': { description: 'A bad filter', content: errorBody },
      },
    },
  },
  '/api/mixing/changes/moment': {
    post: {
      tags: ['Mixing'],
      summary: 'Go back to a moment',
      description:
        'Puts every parameter changed since `at` back where it was then, as one change group the operator can undo (a locator\'s "Back to here"). `data` is null when nothing changed since. Needs `mixing.control`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['at'],
          properties: { at: { type: 'integer', description: 'Unix ms.' } },
        }),
      },
      responses: {
        '200': {
          description: 'Written',
          content: dataOf({ oneOf: [trackedResult, { type: 'null' }] }),
        },
        '400': { description: 'No `at`', content: errorBody },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/scenes': {
    get: {
      tags: ['Mixing'],
      summary: 'Snapshots and console backups',
      description:
        'Newest first, without their lines. When one is taken, renamed, imported or deleted, pages receive `mixing_changed` (`what: scenes`). Needs `mixing.view`.',
      security,
      parameters: [
        {
          name: 'kind',
          in: 'query',
          schema: { type: 'string', enum: ['snapshot', 'backup'] },
        },
        {
          name: 'consoleId',
          in: 'query',
          description: "One saved console's.",
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': {
          description: 'The scenes',
          content: dataOf({ type: 'array', items: scene }),
        },
      },
    },
    post: {
      tags: ['Mixing'],
      summary: 'Take a snapshot or a backup',
      description:
        'Reads every node of the console and keeps it. `capture`: from Capture in the Changes view. Needs `mixing.control`.',
      security,
      requestBody: nameBody(false, {
        kind: { type: 'string', enum: ['snapshot', 'backup'] },
        capture: { type: 'boolean' },
      }),
      responses: {
        '201': { description: 'Taken', content: dataOf(scene) },
        '400': { description: 'A bad `kind` or `name`', content: errorBody },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/scenes/import': {
    post: {
      tags: ['Mixing'],
      summary: 'Import a scene file',
      description:
        "Keeps a .scn file (Church Hub's own, or a console's) as a snapshot or backup, without writing it to the console. Refused unless it is a whole X32 or X Air scene (20 nodes or more, half of them the console's). Needs `mixing.control`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['text'],
          properties: {
            text: { type: 'string', description: "The file's contents." },
            fileName: {
              type: 'string',
              description: 'Its name when the file has none.',
            },
            name: { type: 'string', maxLength: 120 },
            kind: { type: 'string', enum: ['snapshot', 'backup'] },
            consoleId: { type: ['string', 'null'] },
          },
        }),
      },
      responses: {
        '201': { description: 'Imported', content: dataOf(scene) },
        '400': { description: 'Not a console scene', content: errorBody },
      },
    },
  },
  '/api/mixing/scenes/{id}': {
    get: {
      tags: ['Mixing'],
      summary: 'A snapshot or backup',
      description: 'Needs `mixing.view`.',
      security,
      parameters: [id],
      responses: {
        '200': { description: 'The scene', content: dataOf(scene) },
        '404': { description: 'No such scene', content: errorBody },
      },
    },
    put: {
      tags: ['Mixing'],
      summary: 'Rename a snapshot or backup',
      description: 'Needs `mixing.control`.',
      security,
      parameters: [id],
      requestBody: nameBody(true),
      responses: {
        '200': { description: 'Renamed', content: dataOf(scene) },
        '400': { description: 'No `name`', content: errorBody },
        '404': { description: 'No such scene', content: errorBody },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Delete a snapshot or backup',
      description: 'Needs `mixing.control`.',
      security,
      parameters: [id],
      responses: {
        '200': {
          description: 'Deleted',
          content: dataOf({
            type: 'object',
            properties: { deleted: { type: 'integer' } },
          }),
        },
        '404': { description: 'No such scene', content: errorBody },
      },
    },
  },
  '/api/mixing/scenes/{id}/diff': {
    get: {
      tags: ['Mixing'],
      summary: 'Compare a snapshot or backup',
      description:
        'What differs from it to `against`: what the console holds now (`now`, the default) or another scene (A/B). Needs `mixing.view`.',
      security,
      parameters: [
        id,
        {
          name: 'against',
          in: 'query',
          schema: { type: 'string', default: 'now' },
          description: '`now` or a scene id.',
        },
      ],
      responses: {
        '200': {
          description: 'The differences',
          content: dataOf({ type: 'array', items: diffEntry }),
        },
        '400': {
          description: 'Scenes of two console families',
          content: errorBody,
        },
        '404': { description: 'No such scene', content: errorBody },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/scenes/{id}/restore': {
    post: {
      tags: ['Mixing'],
      summary: 'Restore a snapshot or backup',
      description:
        'Writes what differs from now, all of it or the chosen strips (`ch/01`, `bus/02`) and sections (`config`, `input`, `gate`, `dynamics`, `eq`, `insert`, `mix`, `sends`, `groups`, `fx`, `console`, `routing`), as one change group the operator undoes in one step: no confirmation. `dryRun` only says what it would write. Needs `mixing.control`.',
      security,
      parameters: [id],
      requestBody: {
        required: false,
        content: json({
          type: 'object',
          properties: {
            strips: { type: 'array', items: { type: 'string' } },
            categories: { type: 'array', items: { type: 'string' } },
            dryRun: { type: 'boolean' },
          },
        }),
      },
      responses: {
        '200': { description: 'Restored', content: dataOf(restoreResult) },
        '404': { description: 'No such scene', content: errorBody },
        '409': notConnected,
        '502': {
          description: 'The console did not take a value (`failed`)',
          content: dataOf(restoreResult),
        },
      },
    },
  },
  '/api/mixing/scenes/{id}/file': {
    get: {
      tags: ['Mixing'],
      summary: 'Download a scene file',
      description:
        "The scene as a .scn file another Church Hub imports (one `#church-hub` header line, then the console's lines). Needs `mixing.view`.",
      security,
      parameters: [id],
      responses: {
        '200': {
          description: 'The file',
          content: { 'text/plain': { schema: { type: 'string' } } },
        },
        '404': { description: 'No such scene', content: errorBody },
      },
    },
  },
  '/api/mixing/locators': {
    get: {
      tags: ['Mixing'],
      summary: 'Locators',
      description:
        'Moments marked in the Changes view ("Sermon", "Worship"), oldest first. Changes ping `mixing_changed` (`what: locators`). Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'The locators',
          content: dataOf({ type: 'array', items: locator }),
        },
      },
    },
    post: {
      tags: ['Mixing'],
      summary: 'Mark a moment',
      description: '`at` defaults to now. Needs `mixing.control`.',
      security,
      requestBody: nameBody(false, { at: { type: 'integer' } }),
      responses: {
        '201': { description: 'Marked', content: dataOf(locator) },
        '400': { description: 'A bad `name` or `at`', content: errorBody },
      },
    },
  },
  '/api/mixing/locators/{id}': {
    put: {
      tags: ['Mixing'],
      summary: 'Rename or move a locator',
      description: 'Needs `mixing.control`.',
      security,
      parameters: [id],
      requestBody: nameBody(true, { at: { type: 'integer' } }),
      responses: {
        '200': { description: 'Changed', content: dataOf(locator) },
        '400': { description: 'Neither `name` nor `at`', content: errorBody },
        '404': { description: 'No such locator', content: errorBody },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Remove a locator',
      description: 'Needs `mixing.control`.',
      security,
      parameters: [id],
      responses: {
        '200': {
          description: 'Removed',
          content: dataOf({
            type: 'object',
            properties: { deleted: { type: 'integer' } },
          }),
        },
        '404': { description: 'No such locator', content: errorBody },
      },
    },
  },
  '/api/mixing/watch': {
    get: {
      tags: ['Mixing'],
      summary: 'Who watches the console',
      description:
        'The console\'s own moves (the desk, another app) are logged and streamed only while a page has the Changes view open (`{ type: "mixing_watch", payload: { on: true } }` on the socket) or an agent holds a lease (CH-259); the operator\'s locks follow it always. When watching resumes, what changed meanwhile is logged at once (reason `while_away`). Needs `mixing.view`.',
      security,
      responses: {
        '200': { description: 'Who watches', content: dataOf(watchStatus) },
      },
    },
    post: {
      tags: ['Mixing'],
      summary: 'Hold a watch lease',
      description:
        'Watches for `seconds` (at most 3600) on behalf of `holder`; renew it to keep watching, `seconds` 0 stops. Needs `mixing.view`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['holder', 'seconds'],
          properties: {
            holder: { type: 'string' },
            seconds: { type: 'integer', minimum: 0, maximum: 3600 },
          },
        }),
      },
      responses: {
        '200': { description: 'Who watches', content: dataOf(watchStatus) },
        '400': { description: 'No `holder` or `seconds`', content: errorBody },
      },
    },
  },
}
