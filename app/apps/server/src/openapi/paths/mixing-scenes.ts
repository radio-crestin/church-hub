import {
  dataOf,
  diffEntry,
  id,
  nameBody,
  notConnected,
  restoreResult,
} from './mixing-scene-schemas'
import { errorBody, json, security } from './mixing-schemas'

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
      description:
        'The saved console it was read from (Settings › Mixing › Devices).',
    },
    family: { type: 'string', enum: ['x32', 'xair', 'wing'] },
    name: {
      type: 'string',
      description: 'Empty: the app names it by when and how it was made.',
    },
    nodeCount: { type: 'integer' },
    missing: {
      type: 'integer',
      description:
        'Nodes the console never answered for when it was read (0: a whole scene)',
    },
    createdAt: { type: 'integer', description: 'Unix time in ms.' },
    updatedAt: { type: 'integer', description: 'Unix time in ms.' },
  },
}

/** Snapshots and console backups: taken, imported, compared, restored, downloaded. */
export const mixingScenesPaths = {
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
        'Reads every node of the console and keeps it; nodes it never answers for, even asked again, are kept as `missing` (unknown in diffs, left as they are by a restore). `capture`: from Capture in the Changes view. Needs `mixing.control`.',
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
        "Keeps a .scn file (Church Hub's own, or a console's) as a snapshot or backup, without writing it to the console. Only the sound is kept: nodes the console family has whose section is sound (input, gate, dynamics, EQ, inserts, mix, sends, groups, automix, FX, GEQ, names and colours); other lines, `/-stat` and `/-prefs` are dropped. Refused unless it is a whole X32 or X Air scene (20 sound nodes or more, half of its nodes the console's), with a known `family` in its header, and at most 1 MB. Needs `mixing.control`.",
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
        '400': {
          description: 'Not a console scene, or an unknown `family`',
          content: errorBody,
        },
        '413': { description: 'Bigger than 1 MB', content: errorBody },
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
        '400': {
          description: 'No `name`, or a console’s default configuration',
          content: errorBody,
        },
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
        '400': {
          description: 'A console’s default configuration, never deleted',
          content: errorBody,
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
        "Writes what differs from now, all of it or the chosen strips (`ch/01`, `bus/02`) and sections (`config`, `input`, `gate`, `dynamics`, `eq`, `insert`, `mix`, `sends`, `groups`, `fx`, `console`, `routing`), as one change group the operator undoes in one step: no confirmation. Only the sound is written: routing, +48V and the console's own settings (oscillator, talkback) stay as they are, counted in `held`, unless `withSetup` (the app asks first, naming them); solo, `/-stat` and `/-prefs` never change. When the console stops answering midway it still answers 200, with `partial` and `failed`: what was written is in `groupId`, to undo. `dryRun` only says what it would write. Needs `mixing.control`.",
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
            withSetup: {
              type: 'boolean',
              description:
                "Writes routing, +48V and the console's own settings too: needs `mixing.setup` (not for a `dryRun`).",
            },
          },
        }),
      },
      responses: {
        '200': {
          description: 'Restored, all of it or in part (`partial`)',
          content: dataOf(restoreResult),
        },
        '403': {
          description: '`withSetup` without `mixing.setup`',
          content: errorBody,
        },
        '404': { description: 'No such scene', content: errorBody },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/scenes/{id}/undelete': {
    post: {
      tags: ['Mixing'],
      summary: 'Bring back a deleted snapshot or backup',
      description:
        "A delete's Undo: the scene comes back as it was (its id, origin and dates). Deleted scenes are kept 10 minutes, the newest 20. Needs `mixing.control`.",
      security,
      parameters: [id],
      responses: {
        '201': { description: 'Back', content: dataOf(scene) },
        '404': {
          description: 'Deleted too long ago, or never',
          content: errorBody,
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
}
