import { dataOf, notConnected } from './mixing-scene-schemas'
import { errorBody, json, security } from './mixing-schemas'

const mixerRef = {
  type: 'object',
  description: 'The mixer it acted on: the console itself.',
  properties: {
    kind: { type: 'string', enum: ['console'] },
    id: {
      type: 'string',
      description: 'The saved console id, or its address',
    },
    name: { type: 'string' },
  },
}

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
    mixer: mixerRef,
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
        "The X Air's 64 snapshot slots as it reports them now: each slot's name (empty: nothing saved there) and recall scope (one `+` recalled or `-` kept safe per section), and the slot loaded last. Read when asked. Needs `mixing.view`.",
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
              lastLoaded: {
                type: 'object',
                nullable: true,
                properties: {
                  slot: { type: 'integer' },
                  name: { type: 'string' },
                },
              },
              mixer: mixerRef,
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
        'Keeps a backup of the live mix (Scenes › Backups), has the console load the slot, and logs what it changed as one change group of the person who asked (reason `console-snapshot:<slot>:<name>`): undoing the group puts the mix back. Needs `mixing.control`.',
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
              mixer: mixerRef,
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
        'Has the console save the live mix into the slot under `name`, replacing what it held. Only with `confirmed: true`. Needs `mixing.control`.',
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
        'Names the slot on the console (its memory, not the mix: nothing is logged). Needs `mixing.control`.',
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
}
