/** Schemas the Changes view's paths share: scenes, moments, locators. */
import {
  errorBody,
  json,
  mixParamValue,
  namedSetting,
  target,
} from './mixing-schemas'

export const id = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer' },
}
export const dataOf = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

export const diffEntry = {
  type: 'object',
  description:
    "One parameter that differs, by the change log's names, from `before` to `after`.",
  properties: {
    target,
    param: { type: 'string', example: 'level' },
    address: {
      type: 'string',
      example: '/ch/01/mix/fader',
      description:
        "The console's address (scene diffs, and the log's while a console is connected).",
    },
    before: { oneOf: [mixParamValue, { type: 'null' }] },
    after: { oneOf: [mixParamValue, { type: 'null' }] },
    count: {
      type: 'integer',
      description: 'How many logged changes it took (1 for scenes).',
    },
    setting: namedSetting,
    setup: {
      type: 'string',
      enum: ['routing', 'phantom', 'console'],
      description:
        "Not sound but setup (routing, +48V, the console's own settings such as the oscillator and talkback), which a restore or Back to leaves as it is unless `withSetup`. On the log's diffs only while a console is connected.",
    },
  },
}

export const nameBody = (required: boolean, extra: object = {}) => ({
  required,
  content: json({
    type: 'object',
    properties: { name: { type: 'string', maxLength: 120 }, ...extra },
  }),
})

export const notConnected = {
  description: 'The mixer is not connected',
  content: errorBody,
}

/** What a restore or a Back to wrote (or would write). */
export const restoreResult = {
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
      description:
        'The write the console did not take (it stopped answering): what came before it is on the console and in `groupId`, so Undo still takes it back.',
      properties: { address: { type: 'string' }, error: { type: 'string' } },
    },
    partial: {
      type: 'boolean',
      description:
        'True when `failed`, or when some nodes were never read (`unread`): only part of it was written.',
    },
    unread: {
      type: 'array',
      items: { type: 'string' },
      description:
        "Scene nodes the console didn't answer for, even asked again: left as they are.",
    },
    held: {
      type: 'array',
      description:
        'Setup that differs and was left as it is, by kind; restore again with `withSetup` to write it too.',
      items: {
        type: 'object',
        properties: {
          setup: { type: 'string', enum: ['routing', 'phantom', 'console'] },
          count: { type: 'integer' },
        },
      },
    },
  },
}
