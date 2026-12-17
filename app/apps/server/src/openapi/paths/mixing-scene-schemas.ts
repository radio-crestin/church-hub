/** Schemas the Changes view's paths share: scenes, moments, locators. */
import { errorBody, json, mixParamValue, target } from './mixing-schemas'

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
      description: "The console's address (scene diffs only).",
    },
    before: { oneOf: [mixParamValue, { type: 'null' }] },
    after: { oneOf: [mixParamValue, { type: 'null' }] },
    count: {
      type: 'integer',
      description: 'How many logged changes it took (1 for scenes).',
    },
    setup: {
      type: 'string',
      enum: ['routing', 'phantom', 'console'],
      description:
        "Scene diffs: not sound but setup (routing, +48V, the console's own settings such as the oscillator and talkback), which a restore leaves as it is unless `withSetup`.",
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
