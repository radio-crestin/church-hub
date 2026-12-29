import {
  dataOf,
  diffEntry,
  nameBody,
  notConnected,
} from './mixing-scene-schemas'
import { errorBody, mixerTag, security } from './mixing-schemas'

const configuration = {
  type: 'object',
  description:
    "A mixer's saved configuration: the base the OBS scene and song layers go on top of.",
  properties: {
    id: { type: 'integer', description: '0: the default configuration.' },
    name: { type: 'string', example: 'Sunday service' },
    isDefault: {
      type: 'boolean',
      description:
        'The default configuration, always there and first: how the mixer was before a saved one was used. It keeps itself, so it is never renamed, deleted or saved over.',
    },
    createdAt: { type: 'integer', description: 'Unix time in ms.' },
    updatedAt: { type: 'integer', description: 'Unix time in ms.' },
  },
}

const mixer = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['console', 'virtual'] },
    id: {
      type: 'string',
      description: "The saved console's id, or `virtual`.",
    },
    name: { type: ['string', 'null'] },
    console: {
      type: 'object',
      description: "A console's address.",
      properties: {
        kind: { type: 'string', enum: ['x32', 'xair', 'wing', 'practice'] },
        host: { type: 'string' },
        port: { type: 'integer' },
      },
    },
    connected: {
      type: 'boolean',
      description:
        'The connected console; the virtual mixer while a console feeds it.',
    },
    active: {
      type: 'boolean',
      description: 'The chosen console: where changes go when none is named.',
    },
    configurations: { type: 'array', items: configuration },
    activeConfigId: {
      type: 'integer',
      description: 'The configuration it is on (0: the default one).',
    },
    editedSince: {
      type: 'integer',
      description:
        'Changes people made on it since that configuration was applied or saved (0: as saved).',
    },
  },
}

const mixerParam = {
  name: 'mixer',
  in: 'path',
  required: true,
  description: "The saved console's id, or `virtual`.",
  schema: { type: 'string' },
}
const configParam = {
  name: 'configId',
  in: 'path',
  required: true,
  schema: { type: 'integer' },
}

const saved = dataOf({
  type: 'object',
  properties: { mixer: mixerTag, configuration },
})

const notThisConsole = {
  description:
    'Another console than the connected one (pick it first), a bad `name`, or a configuration of another mixer',
  content: errorBody,
}

/** The mixer picker: the consoles and the virtual mixer, and their saved configurations (CH-324). */
export const mixingMixersPaths = {
  '/api/mixing/mixers': {
    get: {
      tags: ['Mixing'],
      summary: 'The mixers and their configurations',
      description:
        "The saved consoles (the desks in the room, changed over OSC; one connected at a time), then Church Hub's virtual mixer (its processing of the console's USB channels for the broadcast). Each with its configurations, the one it is on and how many edits since. When one is saved, renamed, deleted or switched to, pages receive `mixing_changed` (`what: mixers`). Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'The mixers',
          content: dataOf({ type: 'array', items: mixer }),
        },
      },
    },
  },
  '/api/mixing/mixers/{mixer}/configurations': {
    post: {
      tags: ['Mixing'],
      summary: 'Save a new configuration',
      description:
        "Keeps how the mixer is now (a console's whole scene, the virtual mixer's settings) under `name`, and puts the mixer on it. A console must be the connected one. Needs `mixing.control`.",
      security,
      parameters: [mixerParam],
      requestBody: nameBody(true),
      responses: {
        '201': { description: 'Saved', content: saved },
        '400': notThisConsole,
        '409': notConnected,
      },
    },
  },
  '/api/mixing/mixers/{mixer}/configurations/{configId}': {
    put: {
      tags: ['Mixing'],
      summary: 'Rename a configuration',
      description:
        'Any saved console’s, connected or not; not the default one (400). Needs `mixing.control`.',
      security,
      parameters: [mixerParam, configParam],
      requestBody: nameBody(true),
      responses: {
        '200': { description: 'Renamed', content: dataOf(configuration) },
        '400': notThisConsole,
        '404': { description: 'No such configuration', content: errorBody },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Delete a configuration',
      description:
        'A mixer on it is then on its default configuration, which keeps how the mixer is now: nothing is written to it. The default one is not deleted (400). Needs `mixing.control`.',
      security,
      parameters: [mixerParam, configParam],
      responses: {
        '200': {
          description: 'Deleted',
          content: dataOf({
            type: 'object',
            properties: { deleted: { type: 'integer' } },
          }),
        },
        '400': notThisConsole,
        '404': { description: 'No such configuration', content: errorBody },
      },
    },
  },
  '/api/mixing/mixers/{mixer}/configurations/{configId}/save': {
    post: {
      tags: ['Mixing'],
      summary: 'Save over a configuration',
      description:
        'Keeps how the mixer is now in this configuration (after edits), and puts the mixer on it: its edits count starts over. Not over the default one (400). Needs `mixing.control`.',
      security,
      parameters: [mixerParam, configParam],
      responses: {
        '200': { description: 'Saved', content: saved },
        '400': notThisConsole,
        '409': notConnected,
      },
    },
  },
  '/api/mixing/mixers/{mixer}/configurations/{configId}/apply': {
    post: {
      tags: ['Mixing'],
      summary: 'Switch to a configuration',
      description:
        'On a console, writes what differs from now as one change group ("Switched to <name>", reason `configuration:<name>`) that one undo takes back; routing and +48V stay as they are. On the virtual mixer, puts back its sections\' settings. A mixer that leaves its default configuration is kept in it first, as it is now, so switching to the default one (0) puts that back. `dryRun` only says what would change. 200 even when the console stopped answering midway (`failed`): a mixer that was leaving its default configuration is then on the new one, in part. Needs `mixing.control`.',
      security,
      parameters: [mixerParam, configParam],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: { dryRun: { type: 'boolean' } },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Switched, or what it would change',
          content: dataOf({
            type: 'object',
            properties: {
              mixer: mixerTag,
              configuration: {
                type: 'object',
                properties: {
                  id: { type: 'integer' },
                  name: { type: 'string' },
                },
              },
              planned: {
                type: 'array',
                items: diffEntry,
                description: "A console's parameters that differ from now.",
              },
              sections: {
                type: 'array',
                items: { type: 'string', example: 'hostFx' },
                description: "The virtual mixer's sections that differ.",
              },
              groupId: { type: ['string', 'null'] },
              applied: { type: 'integer' },
              failed: {
                type: ['object', 'null'],
                properties: {
                  address: { type: 'string' },
                  error: { type: 'string' },
                },
              },
            },
          }),
        },
        '400': notThisConsole,
        '404': { description: 'No such configuration', content: errorBody },
        '409': notConnected,
      },
    },
  },
}
