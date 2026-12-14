import { errorBody, mixValue } from './mixing'

const security = [{ bearerAuth: [] }, { cookieAuth: [] }]

const json = (schema: object) => ({ 'application/json': { schema } })

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const scope = {
  type: 'string',
  enum: ['default', 'content', 'scene', 'song'],
  description:
    '`default`: always. `content`: while that kind of content is on screen (works without OBS). `scene`: while that OBS scene is on air. `song`: while that song is on screen. The effective mix is the default, then the content’s, the scene’s and the song’s override: a later layer’s value wins.',
}

const layer = {
  type: 'object',
  properties: {
    scope,
    key: {
      type: 'string',
      description:
        "'' for the default; `song`, `bible`, `announcement` or `versete_tineri` for content; the OBS scene's name; or the song's id.",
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
        content: {
          type: ['string', 'null'],
          enum: ['song', 'bible', 'announcement', 'versete_tineri', null],
        },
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
    '`default`, `content/{kind}`, `scene/{OBS scene name, URL-encoded}` or `song/{song id}`.',
}

const notConnected = {
  description: 'The mixer is not connected',
  content: errorBody,
}

const following =
  'When it applies, the console follows at once: only what differs from what it has is written, as one change group (`source: automation`), skipping parameters the operator has taken over. A value only an override sets goes back to what the console had before, once no layer sets it.'

export const mixingFollowPaths = {
  '/api/mixing/mixes': {
    get: {
      tags: ['Mixing'],
      summary: 'The default mix and its overrides',
      description:
        'Every mix layer this computer has: the default and the overrides per content kind, OBS scene and song. When one changes, pages receive `mixing_changed` (`what: mixes`). Needs `mixing.view`.',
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
      description: `Saves exactly these values (one per parameter: a later one replaces an earlier). ${following} Needs \`mixing.control\`.`,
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
          description:
            'A value no console can take, or an unknown content kind',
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
        "Saves what the console has now as the default mix: the parameters in `params` (their values are ignored), else the default's own, else every channel's and bus's mute and fader. Needs `mixing.control`.",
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
        'Whether the mix follows the service or is paused, where the service is (OBS scene, content and song on screen), the layers that apply and the effective mix. Needs `mixing.view`.',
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
