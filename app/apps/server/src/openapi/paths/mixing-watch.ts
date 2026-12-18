import { dataOf } from './mixing-scene-schemas'
import { errorBody, json, security } from './mixing-schemas'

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

/** Who watches the console: pages with Changes open, agents' leases. */
export const mixingWatchPaths = {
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
        'Watches for `seconds` (at most 3600) on behalf of `holder`; renew it to keep watching, `seconds` 0 stops. At most 20 holders at once. Needs `mixing.view`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['holder', 'seconds'],
          properties: {
            holder: { type: 'string', maxLength: 100 },
            seconds: { type: 'integer', minimum: 0, maximum: 3600 },
          },
        }),
      },
      responses: {
        '200': { description: 'Who watches', content: dataOf(watchStatus) },
        '400': {
          description: 'No `holder` or `seconds`, or 20 holders already',
          content: errorBody,
        },
      },
    },
  },
}
