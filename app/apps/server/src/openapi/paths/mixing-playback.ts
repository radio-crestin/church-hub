import { dataOf } from './mixing-scene-schemas'
import { security } from './mixing-schemas'

const playback = {
  type: ['object', 'null'],
  description: 'null when nothing plays',
  properties: {
    id: { type: 'string' },
    recordingId: {
      type: ['string', 'null'],
      description: 'The recording playing; null for a single file.',
    },
    title: { type: 'string' },
    status: {
      type: 'string',
      enum: ['playing', 'paused', 'ended'],
      description: '`ended`: it ran out and is being stopped.',
    },
    positionMs: { type: 'number' },
    durationMs: { type: 'number' },
  },
}

/** What plays through the console, for the sidebar on every page. */
export const mixingPlaybackPaths = {
  '/api/mixing/playback': {
    get: {
      tags: ['Mixing'],
      summary: 'What plays through the console now',
      description:
        "The same as the `playback_status` tool's `playback`, with its tracks, loop and routing, but without loading the mixing tools, which cost the server about 45 MB: every page asks it as it opens. When it changes, pages receive `mixing_changed` (`what: playback`) over the WebSocket and read it again. Needs `mixing.view`.",
      security,
      responses: {
        '200': {
          description: 'What plays, or null',
          content: dataOf(playback),
        },
      },
    },
  },
}
