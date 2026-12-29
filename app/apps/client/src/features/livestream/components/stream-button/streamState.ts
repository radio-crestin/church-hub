export type StreamState = 'idle' | 'starting' | 'live' | 'stopping'

/** The livestream's state in words; `live` has its button's own word too. */
export const STREAM_STATE_LABELS = {
  idle: 'stream.notStreaming',
  starting: 'stream.starting',
  live: 'stream.isLive',
  stopping: 'stream.stopping',
} as const satisfies Record<StreamState, string>

export const STREAM_BUTTON_LABELS = {
  idle: 'stream.startStream',
  starting: 'stream.starting',
  live: 'stream.stopStream',
  stopping: 'stream.stopping',
} as const satisfies Record<StreamState, string>
