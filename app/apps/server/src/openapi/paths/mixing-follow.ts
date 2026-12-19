import { errorBody, json, mixValue, security } from './mixing-schemas'

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const scope = {
  type: 'string',
  enum: ['default', 'scene', 'song'],
  description:
    '`default`: always. `scene`: while that OBS scene is on air. `song`: while that song is on screen. The effective mix is the default, then the scene’s and the song’s override: a later layer’s value wins.',
}

const layer = {
  type: 'object',
  properties: {
    scope,
    key: {
      type: 'string',
      description:
        "'' for the default; the OBS scene's name; or the song's id.",
    },
    values: {
      type: 'array',
      items: mixValue,
      description: 'Only the parameters this mix sets.',
    },
    affectsRoom: {
      type: 'boolean',
      description:
        "It changes what the room hears too: a channel's or the main mix's mute or fader (a channel's mute is its `mix/on`, as the livestream's old OBS-scene rules switched it). Sends and buses change only what that bus feeds.",
    },
    orphaned: {
      type: 'boolean',
      description:
        'Its scene or song no longer exists in Church Hub. Deleting a scene or a song never removes its override (that needs `mixing.control`): it stays here until removed, and a scene of the same name brings it back into use.',
    },
    updatedAt: { type: 'integer', description: 'Unix ms' },
  },
}

const followStatus = {
  type: 'object',
  properties: {
    following: {
      type: 'boolean',
      description: 'false: the operator paused it; nothing is applied.',
    },
    state: {
      type: 'string',
      enum: ['following', 'paused', 'disconnected'],
      description: '`disconnected`: following, but no mixer answers.',
    },
    moment: {
      type: 'object',
      description: 'Where the service is: what decides the active overrides.',
      properties: {
        obsScene: { type: ['string', 'null'] },
        songId: { type: ['integer', 'null'] },
      },
    },
    activeLayers: {
      type: 'array',
      description: 'The layers that apply now, the lowest first.',
      items: {
        type: 'object',
        properties: { scope, key: { type: 'string' } },
      },
    },
    effective: {
      type: 'array',
      description: 'The effective mix: each value and the layer it comes from.',
      items: {
        type: 'object',
        properties: { value: mixValue, scope, key: { type: 'string' } },
      },
    },
  },
}

const layerPath = {
  name: 'path',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description:
    '`default`, `scene/{OBS scene name, URL-encoded}` or `song/{song id}`.',
}

const notConnected = {
  description: 'The mixer is not connected',
  content: errorBody,
}

const following =
  'When it applies, the console follows at once: only what differs from what it has is written, as one change group (`source: automation`, `userRule`: the user’s own saved settings, so the protected-strip and step limits don’t apply), skipping parameters the operator has taken over. A value only an override sets goes back to what the console had before, once no layer sets it.'

export const mixingFollowPaths = {
  '/api/mixing/mixes': {
    get: {
      tags: ['Mixing'],
      summary: 'The default mix and its overrides',
      description:
        'Every mix layer this computer has: the default and the overrides per OBS scene and song. When one changes, pages receive `mixing_changed` (`what: mixes`). Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'The layers',
          content: data({ type: 'array', items: layer }),
        },
      },
    },
  },
  '/api/mixing/mixes/{path}': {
    put: {
      tags: ['Mixing'],
      summary: 'Save the default mix or an override',
      description: `Saves exactly these values (one per parameter: a later one replaces an earlier). ${following} Needs \`mixing.control\`, and \`mixing.setup\` too for the console's setup (routing, +48V, its own settings).`,
      security,
      parameters: [layerPath],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: { values: { type: 'array', items: mixValue } },
          required: ['values'],
          example: {
            values: [
              {
                target: { kind: 'channel', number: 13 },
                param: 'level',
                value: 0,
              },
              {
                target: { kind: 'send', channel: 13, bus: 5 },
                param: 'level',
                value: -6,
              },
            ],
          },
        }),
      },
      responses: {
        '200': { description: 'Saved', content: data(layer) },
        '400': {
          description: 'A value no console can take',
          content: errorBody,
        },
        '404': { description: 'No such song', content: errorBody },
      },
    },
    patch: {
      tags: ['Mixing'],
      summary: 'Change some values of the default mix or an override',
      description: `Adds or replaces the values in \`set\` and drops the parameters in \`remove\` (\`{ target, param }\`), keeping the rest: one setting at a time, without sending the whole layer. Creates the layer when there is none; a layer left with no values is removed (\`data: null\`). ${following} Needs \`mixing.control\`, and \`mixing.setup\` too for the console's setup (routing, +48V, its own settings).`,
      security,
      parameters: [layerPath],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            set: { type: 'array', items: mixValue },
            remove: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  target: mixValue.properties.target,
                  param: mixValue.properties.param,
                },
                required: ['target', 'param'],
              },
            },
          },
          example: {
            set: [
              {
                target: { kind: 'channel', number: 7 },
                param: 'on',
                value: false,
              },
            ],
            remove: [
              { target: { kind: 'channel', number: 3 }, param: 'level' },
            ],
          },
        }),
      },
      responses: {
        '200': {
          description:
            'The layer now, or null when it was left empty and removed',
          content: data({ oneOf: [layer, { type: 'null' }] }),
        },
        '400': {
          description: 'Nothing to change, or a bad value',
          content: errorBody,
        },
        '404': { description: 'No such song', content: errorBody },
      },
    },
    delete: {
      tags: ['Mixing'],
      summary: 'Remove an override, or clear the default mix',
      description: `What it set goes back to the layer below. ${following} Needs \`mixing.control\`.`,
      security,
      parameters: [layerPath],
      responses: {
        '200': { description: 'Removed' },
        '404': { description: 'There was none', content: errorBody },
      },
    },
  },
  '/api/mixing/mixes/default/capture': {
    post: {
      tags: ['Mixing'],
      summary: 'Save the console as the default mix',
      description:
        "Saves what the console has now as the default mix: the parameters in `params` (their values are ignored), else the default's own, else every channel's and bus's mute and fader. Needs `mixing.control`, and `mixing.setup` too for the console's setup (routing, +48V, its own settings).",
      security,
      requestBody: {
        required: false,
        content: json({
          type: 'object',
          properties: { params: { type: 'array', items: mixValue } },
        }),
      },
      responses: {
        '200': { description: 'The default mix', content: data(layer) },
        '409': notConnected,
      },
    },
  },
  '/api/mixing/following': {
    get: {
      tags: ['Mixing'],
      summary: 'Following the service',
      description:
        'Whether the mix follows the service or is paused, where the service is (the OBS scene on air and the song on screen), the layers that apply and the effective mix. Needs `mixing.view`.',
      security,
      responses: {
        '200': { description: 'The status', content: data(followStatus) },
      },
    },
    put: {
      tags: ['Mixing'],
      summary: 'Follow the service, or pause',
      description:
        'Paused, nothing is applied. Following again, the console catches up with the effective mix at once. Remembered on this computer. Needs `mixing.control`.',
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: { following: { type: 'boolean' } },
          required: ['following'],
        }),
      },
      responses: {
        '200': { description: 'The status', content: data(followStatus) },
        '400': {
          description: '`following` is not a boolean',
          content: errorBody,
        },
      },
    },
  },
}
