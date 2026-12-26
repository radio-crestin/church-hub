import {
  dataOf,
  diffEntry,
  notConnected,
  restoreResult,
} from './mixing-scene-schemas'
import { errorBody, json, security } from './mixing-schemas'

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
  {
    name: 'agent',
    in: 'query',
    description:
      'Comma-separated agents, by name (`Claude Code`, `Codex`): what they changed over MCP, or by a proposal a person applied.',
    schema: { type: 'string' },
  },
  {
    name: 'session',
    in: 'query',
    description:
      "Comma-separated terminal ids (Mixing › Agents): what those sessions' agents changed.",
    schema: { type: 'string' },
  },
]

/** The Changes view's diffs over a span of the log, and going back to a moment. */
export const mixingMomentsPaths = {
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
        "Puts every sound parameter changed since `at` back where it was then, as one change group the operator can undo (a locator's \"Back to here\"). Routing, +48V and the console's own settings changed since are held, counted in `held`, unless `withSetup` (the app asks first, naming them), as a scene restore does. When the console stops answering midway it answers 200 with `partial` and `failed`; what was written is in `groupId`. The virtual mixer's Host FX changed since goes back too, in the same group. `data` is null when nothing changed since. Needs `mixing.control`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['at'],
          properties: {
            at: { type: 'integer', description: 'Unix ms.' },
            withSetup: {
              type: 'boolean',
              description:
                "Also put back routing, +48V and the console's settings changed since: needs `mixing.setup`.",
            },
          },
        }),
      },
      responses: {
        '200': {
          description: 'Written',
          content: dataOf({ oneOf: [restoreResult, { type: 'null' }] }),
        },
        '403': {
          description: '`withSetup` without `mixing.setup`',
          content: errorBody,
        },
        '400': { description: 'No `at`', content: errorBody },
        '409': notConnected,
      },
    },
  },
}
