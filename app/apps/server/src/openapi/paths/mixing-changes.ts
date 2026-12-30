import { changeFilterParameters } from './mixing-moments'
import {
  errorBody,
  json,
  mixChange,
  mixValue,
  security,
  trackedResult,
} from './mixing-schemas'

const undoResult = {
  type: 'object',
  properties: {
    undone: {
      type: 'array',
      items: mixChange,
      description: "The undo's own changes (source `undo`).",
    },
    refused: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          changeId: { type: 'integer' },
          reason: {
            type: 'string',
            enum: [
              'changed_since',
              'already_undone',
              'not_undoable',
              'other_mixer',
              'mixer_removed',
              'removes_mixer',
            ],
            description:
              '`changed_since`: the parameter moved after the change (`current` is what the console has now). `already_undone`. `not_undoable`: a skipped change, or one whose value before was not known. `other_mixer`: made on another console than the connected one. `mixer_removed`: that mixer is gone. `removes_mixer`: undoing it removes a mixer (`current` is its name), and nothing was undone: ask the person, then send `confirmRemoval`.',
          },
          current: {
            oneOf: [
              { type: 'boolean' },
              { type: 'number' },
              { type: 'string' },
            ],
          },
        },
      },
    },
    failed: {
      type: ['object', 'null'],
      properties: { change: mixValue, error: { type: 'string' } },
    },
  },
}

const undoBody = {
  required: false,
  content: json({
    type: 'object',
    properties: {
      force: {
        type: 'boolean',
        description:
          'Write the values back even where the parameter moved since (or was undone already).',
      },
      confirmRemoval: {
        type: 'boolean',
        description:
          'The person said yes to removing the mixer this undo takes away, with all it was set up with since.',
      },
    },
  }),
}

const undoResponses = (what: string) => ({
  '200': {
    description: `${what} undone (\`refused\` lists what was left as it is)`,
    content: json({ type: 'object', properties: { data: undoResult } }),
  },
  '404': { description: `No such ${what.toLowerCase()}`, content: errorBody },
  '409': {
    description:
      'Nothing undone: every change was refused (`refused` says why), or the mixer is not connected',
    content: json({ type: 'object', properties: { data: undoResult } }),
  },
  '502': {
    description: 'The console did not take a value back (`failed`)',
    content: json({ type: 'object', properties: { data: undoResult } }),
  },
})

const safety = {
  type: 'object',
  properties: {
    preacherChannel: {
      type: ['integer', 'null'],
      description:
        "The preacher's channel: automation and the assistant never mute or lower its strip.",
    },
    limits: {
      type: 'object',
      description:
        'What automation and the assistant write within; the operator and an undo are never limited.',
      properties: {
        maxLevelStepDb: {
          type: 'number',
          example: 10,
          description:
            'One change may move a level at most this far (dB). Automation fading a send fully out or back in (to or from `offDb`) is a switch, not a step.',
        },
        offDb: { type: 'number', example: -90 },
        rateWindowMs: { type: 'integer', example: 10000 },
        maxWritesPerParameter: {
          type: 'integer',
          example: 4,
          description: 'Writes to one parameter per `rateWindowMs`.',
        },
        minAiSetIntervalMs: {
          type: 'integer',
          example: 10000,
          description:
            'The assistant applies at most one change set per this long.',
        },
      },
    },
  },
}

export const mixingChangesPaths = {
  '/api/mixing/changes': {
    get: {
      tags: ['Mixing'],
      summary: 'Changes',
      description:
        'Every change made to the console, newest first, whoever made it: a person in Church Hub, someone on the console or in another app, automation, an undo or the assistant. Each has what the console had before and after, and changes automation or the assistant did not write are listed as skipped, with why. When it grows, pages receive `mixing_changed` (`what: changes`). Needs `mixing.view`.',
      security,
      parameters: [
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        },
        {
          name: 'before',
          in: 'query',
          description:
            'A change id: the page of changes older than it (`nextBefore`).',
          schema: { type: 'integer' },
        },
        ...changeFilterParameters,
      ],
      responses: {
        '200': {
          description: 'A page of changes',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  changes: { type: 'array', items: mixChange },
                  nextBefore: {
                    type: ['integer', 'null'],
                    description: 'The next page; null on the last.',
                  },
                },
              },
            },
          }),
        },
        '400': { description: 'A bad `limit` or `before`', content: errorBody },
      },
    },
  },
  '/api/mixing/changes/{id}/undo': {
    post: {
      tags: ['Mixing'],
      summary: 'Undo a change',
      description:
        "Writes back what the console had before the change (logged as source `undo`); an effect type change's undo puts back the settings its new effect reset too (`resetOf`). Refused when the parameter moved since, unless `force`. Needs `mixing.control`, and `mixing.setup` too for the console's setup (routing, +48V, its own settings).",
      security,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
      ],
      requestBody: undoBody,
      responses: undoResponses('Change'),
    },
  },
  '/api/mixing/changes/groups/{groupId}/undo': {
    post: {
      tags: ['Mixing'],
      summary: 'Undo a group of changes',
      description:
        "Undoes every change of a group (one override switch, one AI proposal) not undone yet, in one undo group. A parameter that moved since is left as it is and listed in `refused`, unless `force`. Needs `mixing.control`, and `mixing.setup` too for the console's setup (routing, +48V, its own settings).",
      security,
      parameters: [
        {
          name: 'groupId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      requestBody: undoBody,
      responses: undoResponses('Group'),
    },
  },
  '/api/mixing/safety': {
    get: {
      tags: ['Mixing'],
      summary: 'Safety limits',
      description:
        "What automation and the assistant may not do: mute or lower the main mix or the preacher's channel (the automations a person made excepted), move a level too far at once, or write a parameter too often. Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'The limits',
          content: json({ type: 'object', properties: { data: safety } }),
        },
      },
    },
    put: {
      tags: ['Mixing'],
      summary: "Set the preacher's channel",
      description:
        "This computer's console only (never synced). Needs `mixing.setup`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            preacherChannel: { type: ['integer', 'null'], minimum: 1 },
          },
          required: ['preacherChannel'],
        }),
      },
      responses: {
        '200': {
          description: 'The limits',
          content: json({ type: 'object', properties: { data: safety } }),
        },
        '400': { description: 'Not a channel number', content: errorBody },
      },
    },
  },
  '/api/mixing/test/agent-write-window': {
    get: {
      tags: ['Mixing'],
      summary:
        'How long until an agent may apply its next change set (test servers only)',
      description:
        'Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere: how long `limits.minAiSetIntervalMs` still holds an agent back, for the e2e specs to wait it out. The log alone does not tell: a set that left its values as they were counts too, and is not logged. Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'The wait, 0 when it may apply one now',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: { waitMs: { type: 'integer', minimum: 0 } },
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/test/apply-tracked': {
    post: {
      tags: ['Mixing'],
      summary: 'Write as automation (test servers only)',
      description:
        'Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere: lets the e2e specs write through applyTracked as `automation` or `ai`, with the safety limits those get. Needs `mixing.control`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            changes: { type: 'array', items: mixValue },
            source: {
              type: 'string',
              enum: ['operator', 'automation', 'undo', 'ai'],
            },
            reason: { type: 'string' },
            groupId: { type: 'string' },
            userRule: { type: 'boolean' },
          },
          required: ['changes', 'source'],
        }),
      },
      responses: {
        '200': {
          description: 'Applied and skipped',
          content: json({
            type: 'object',
            properties: { data: trackedResult },
          }),
        },
      },
    },
  },
  '/api/mixing/test/hostfx-engine-exit': {
    post: {
      tags: ['Mixing'],
      summary: "Kill Host FX's fake audio engine (test servers only)",
      description:
        'Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true, with the fake audio engine), 404 elsewhere: the fake audio process dies as a real one can, its slots gone, so the e2e specs see the server run them again. `failRestarts`: how many of the next tries to run a slot fail. Needs `mixing.setup`.',
      security,
      requestBody: {
        required: false,
        content: json({
          type: 'object',
          properties: { failRestarts: { type: 'integer', minimum: 0 } },
        }),
      },
      responses: {
        '200': {
          description: 'It died',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: { exited: { type: 'boolean' } },
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/test/broadcast-write': {
    post: {
      tags: ['Mixing'],
      summary:
        'Write to the broadcast mix as automation or the assistant (test servers only)',
      description:
        'Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere: lets the e2e specs write to the broadcast mix as `automation` or `ai`, with the guards those get while it is on air (protected speech and master, 10 dB steps, the rate limit). Each change names its node by name (`at`; none: the whole mix) and, for an insert, its id. Needs `mixing.control`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            changes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  at: { type: 'string' },
                  insert: { type: 'string' },
                  param: { type: 'string' },
                  value: {
                    oneOf: [
                      { type: 'number' },
                      { type: 'string' },
                      { type: 'boolean' },
                    ],
                  },
                },
                required: ['param', 'value'],
              },
            },
            source: { type: 'string', enum: ['operator', 'automation', 'ai'] },
            reason: { type: 'string' },
          },
          required: ['changes', 'source'],
        }),
      },
      responses: {
        '200': {
          description: 'Applied and skipped',
          content: json({
            type: 'object',
            properties: { data: trackedResult },
          }),
        },
        '409': {
          description: 'On air: only a person applies this',
          content: errorBody,
        },
      },
    },
  },
  '/api/mixing/test/obs-sound-look': {
    post: {
      tags: ['Mixing'],
      summary: "Look at OBS's sound now (test servers only)",
      description:
        'Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere: what Church Hub does every 20 s while OBS is connected, as if a minute had gone by since the last service. Needs `mixing.setup`.',
      security,
      requestBody: {
        required: false,
        content: json({
          type: 'object',
          properties: {
            fresh: {
              type: 'boolean',
              description:
                "Forget first which of OBS's sounds were lined up with the cameras.",
            },
            lateMs: {
              type: 'number',
              nullable: true,
              description:
                "How late the mixer's sound card's sound comes from now on, instead of what is measured: a calm computer, or one that stalls. null: as measured again.",
            },
            cardPpm: {
              type: 'number',
              nullable: true,
              description:
                "The rate of the card's clock against the computer's, in parts per million, as if it had been learned; null: not known.",
            },
          },
        }),
      },
      responses: {
        '200': {
          description: 'It looked',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  looked: { type: 'boolean' },
                  card: {
                    type: 'object',
                    nullable: true,
                    description:
                      "The mixer's sound card's clock, by whoever counts it now: the mix's feed (`mix`), or a watch of the card once OBS's own input for it is kept in sync (`watch <n>`).",
                    properties: {
                      run: { type: 'string' },
                      aheadMs: { type: 'number' },
                      lateMs: {
                        type: 'number',
                        description:
                          'How late its sound came at worst since the last look, while the card is watched.',
                      },
                    },
                  },
                },
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/test/broadcast-feed-drop': {
    post: {
      tags: ['Mixing'],
      summary: 'Cut off what reads the broadcast mix (test servers only)',
      description:
        "Only on a test server (CHURCH_HUB_TEST_MIXING_HOOKS=true), 404 elsewhere: OBS's reading of the mix is cut off as a lost connection would, so the e2e specs see OBS read it again. Needs `mixing.setup`.",
      security,
      responses: {
        '200': {
          description: 'It was cut off',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: { dropped: { type: 'boolean' } },
              },
            },
          }),
        },
      },
    },
  },
}
