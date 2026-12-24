import { dataOf, id, nameBody } from './mixing-scene-schemas'
import { errorBody, security } from './mixing-schemas'

const locator = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', example: 'Sermon' },
    at: { type: 'integer', description: 'The moment it marks (Unix ms).' },
    note: {
      type: 'string',
      description:
        'What happened there, for people and agents; empty for none.',
      example: 'Feedback on the lectern mic',
    },
    recordingId: {
      type: ['string', 'null'],
      description:
        'The recording that ran when it was put: its notes show the marker too.',
    },
    recordingAtMs: {
      type: ['integer', 'null'],
      description: 'Where in that recording (ms, pauses left out).',
    },
  },
}

const note = { type: 'string', maxLength: 2000 }

/** Locators: the moments marked in the Changes view. */
export const mixingLocatorsPaths = {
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
      description:
        '`at` defaults to now: a marker put now while a recording runs is among its notes too. Needs `mixing.control`.',
      security,
      requestBody: nameBody(false, { at: { type: 'integer' }, note }),
      responses: {
        '201': { description: 'Marked', content: dataOf(locator) },
        '400': {
          description: 'A bad `name`, `note` or `at`',
          content: errorBody,
        },
      },
    },
  },
  '/api/mixing/locators/{id}': {
    put: {
      tags: ['Mixing'],
      summary: 'Rename or move a locator, or write its note',
      description: 'Needs `mixing.control`.',
      security,
      parameters: [id],
      requestBody: nameBody(true, { at: { type: 'integer' }, note }),
      responses: {
        '200': { description: 'Changed', content: dataOf(locator) },
        '400': {
          description: 'None of `name`, `note` and `at`, or a bad one',
          content: errorBody,
        },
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
  '/api/mixing/locators/{id}/undelete': {
    post: {
      tags: ['Mixing'],
      summary: 'Bring back a removed locator',
      description:
        "A removal's Undo: the same locator comes back (its id, name, note and moment). Removed locators are kept 10 minutes, the newest 20. Needs `mixing.control`.",
      security,
      parameters: [id],
      responses: {
        '201': { description: 'Back', content: dataOf(locator) },
        '404': {
          description: 'Removed too long ago, or never',
          content: errorBody,
        },
      },
    },
  },
}
