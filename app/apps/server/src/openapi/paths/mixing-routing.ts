import { dataOf } from './mixing-scene-schemas'
import { errorBody, security } from './mixing-schemas'

const planText = {
  type: 'object',
  description:
    "A text the app says in the person's language: a key under `mixing:plan.` and its params.",
  properties: {
    key: { type: 'string' },
    params: { type: 'object', additionalProperties: true },
  },
}

const routingUser = {
  type: 'object',
  required: ['address'],
  properties: {
    address: {
      type: 'string',
      description:
        'The routing address: `/routing/usb/03/src`, `/routing/aux/02`, `/routing/main/01`.',
    },
    text: {
      ...planText,
      description:
        'Who holds it: a monitor, a Host FX slot, the solo loop, or the recording or playback that changed it and will put it back.',
    },
    speaker: {
      type: 'object',
      description: 'A room speaker plugged into this out.',
      properties: { name: { type: 'string' }, room: { type: 'string' } },
    },
  },
}

/** What Church Hub relies on in the console's routing. */
export const mixingRoutingPaths = {
  '/api/mixing/routing/users': {
    get: {
      tags: ['Mixing'],
      summary: 'What Church Hub relies on in the routing',
      description:
        "The connected X Air's or WING's outs and USB sends that Church Hub uses, and who: monitors, Host FX slots and the solo loop (the USB sends they read), a recording or the playback that changed the routing and will put it back, and the outs the rooms' speakers are plugged into. Routing & FX › In/Out marks them, so a person sees what a change would break. Empty on an X32. Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'The addresses in use, one entry per user',
          content: dataOf({ type: 'array', items: routingUser }),
        },
        '409': {
          description: 'The mixer is not connected',
          content: errorBody,
        },
      },
    },
  },
}
