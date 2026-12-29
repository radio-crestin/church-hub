import { dataOf, notConnected } from './mixing-scene-schemas'
import { errorBody, json, mixerTag, security } from './mixing-schemas'

const slotParameter = {
  name: 'slot',
  in: 'path',
  required: true,
  description: 'The slot, 1-64.',
  schema: { type: 'integer', minimum: 1, maximum: 64 },
}

const slotWrite = dataOf({
  type: 'object',
  properties: {
    slot: { type: 'integer' },
    name: { type: 'string' },
    mixer: mixerTag,
  },
})

const refused = {
  '400': {
    description:
      'Not an X Air, a slot outside 1-64, an empty slot, no name, or not confirmed',
    content: errorBody,
  },
  '409': notConnected,
}

/** The X Air's own 64 snapshot slots (Mixing › Routing & FX › Console snapshots). */
export const mixingConsoleSnapshotsPaths = {
  '/api/mixing/console-snapshots': {
    get: {
      tags: ['Mixing'],
      summary: "The console's own snapshots",
      description:
        "The X Air's 64 snapshot slots as it reports them now: each slot's name (empty: nothing saved there) and recall scope (one `+` recalled or `-` kept safe per section), and the slot loaded last. On a WING, the scenes of the show open on it (`show`), numbered in the show's order. Read when asked. Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'The slots',
          content: dataOf({
            type: 'object',
            properties: {
              slots: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    slot: { type: 'integer' },
                    name: { type: 'string' },
                    scope: { type: 'string' },
                  },
                },
              },
              show: {
                type: 'string',
                nullable: true,
                description:
                  "A WING's open show, whose scenes these are (empty: none is open); null for a console with numbered slots",
              },
              lastLoaded: {
                type: 'object',
                nullable: true,
                properties: {
                  slot: { type: 'integer' },
                  name: { type: 'string' },
                },
              },
              mixer: mixerTag,
            },
          }),
        },
        ...refused,
      },
    },
  },
  '/api/mixing/console-snapshots/{slot}/load': {
    post: {
      tags: ['Mixing'],
      summary: 'Load a console snapshot',
      description:
        'Keeps a backup of the live mix (Scenes › Backups), has the console load the slot (a WING: the scene at that place of its open show), and logs what it changed as one change group of the person who asked (reason `console-snapshot:<slot>:<name>`): undoing the group puts the mix back. Needs `mixing.setup`: a snapshot holds the console’s routing and settings too.',
      security,
      parameters: [slotParameter],
      responses: {
        '200': {
          description: 'Loaded',
          content: dataOf({
            type: 'object',
            properties: {
              slot: { type: 'integer' },
              name: { type: 'string' },
              groupId: {
                type: 'string',
                nullable: true,
                description: 'The change group; null when nothing changed',
              },
              changed: { type: 'integer' },
              backupId: { type: 'integer' },
              mixer: mixerTag,
            },
          }),
        },
        ...refused,
      },
    },
  },
  '/api/mixing/console-snapshots/{slot}/save': {
    post: {
      tags: ['Mixing'],
      summary: 'Save the live mix into a console snapshot',
      description:
        'Has the console save the live mix into the slot under `name`, replacing what it held. Only with `confirmed: true`: the console keeps no copy of what the slot held, so it cannot be undone (the new name is logged). Needs `mixing.control`.',
      security,
      parameters: [slotParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['name', 'confirmed'],
          properties: {
            name: { type: 'string', maxLength: 31 },
            confirmed: { type: 'boolean' },
          },
        }),
      },
      responses: {
        '200': { description: 'Saved', content: slotWrite },
        ...refused,
      },
    },
  },
  '/api/mixing/console-snapshots/{slot}/rename': {
    post: {
      tags: ['Mixing'],
      summary: 'Rename a console snapshot',
      description:
        'Names the slot on the console; logged in the change log, so Undo puts the old name back. Needs `mixing.control`.',
      security,
      parameters: [slotParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['name'],
          properties: { name: { type: 'string', maxLength: 31 } },
        }),
      },
      responses: {
        '200': { description: 'Renamed', content: slotWrite },
        ...refused,
      },
    },
  },
  '/api/mixing/console-snapshots/{slot}/scope': {
    post: {
      tags: ['Mixing'],
      summary: "Set a console snapshot's recall scope",
      description:
        'What loading the slot recalls, as X AIR Edit sets it: 59 characters, each `+` (recalled) or `-` (kept safe), in this order: channels 1-16, aux, FX returns 1-4, buses 1-6, FX sends 1-4, main LR, DCAs 1-4, FX slots 1-4, then source, input, config, EQ, dynamics, sends to buses 1-6, sends to FX 1-4, fader and pan, mute, In/Out, global config. Logged, so Undo puts it back. Needs `mixing.control`.',
      security,
      parameters: [slotParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['scope'],
          properties: {
            scope: { type: 'string', pattern: '^[+-]{59}$' },
          },
        }),
      },
      responses: {
        '200': { description: 'Set', content: slotWrite },
        ...refused,
      },
    },
  },
  '/api/mixing/console-snapshots/{slot}': {
    delete: {
      tags: ['Mixing'],
      summary: 'Delete a console snapshot',
      description:
        'Empties the slot on the console. It cannot be undone, so only with `confirmed: true`. Needs `mixing.control`.',
      security,
      parameters: [slotParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['confirmed'],
          properties: { confirmed: { type: 'boolean' } },
        }),
      },
      responses: {
        '200': { description: 'Deleted', content: slotWrite },
        ...refused,
      },
    },
  },
  '/api/mixing/console-initialise': {
    post: {
      tags: ['Mixing'],
      summary: 'Initialise the console (factory reset)',
      description:
        "X AIR Edit's Initialize: resets the whole X Air to its factory mix. Only with `confirmName` equal to the mixer's name. A backup of the live mix is kept first and what changed is logged as one change group, so one Undo puts the mix back. Needs `mixing.setup`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['confirmName'],
          properties: { confirmName: { type: 'string' } },
        }),
      },
      responses: {
        '200': {
          description: 'Initialised',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  groupId: { type: 'string', nullable: true },
                  changed: { type: 'integer' },
                  backupId: { type: 'integer' },
                },
              },
            },
          }),
        },
        ...refused,
      },
    },
  },
}
