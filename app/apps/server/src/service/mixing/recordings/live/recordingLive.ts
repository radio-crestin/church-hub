import { mixingLogger } from '../../logger'

/** What a Recordings page shows moving: a recording's input levels and time, a playback's position. */
export type RecordingLiveFrame =
  | {
      kind: 'recording'
      id: string
      /** Peak per track since the last frame, dBFS. */
      levels: number[]
      positionMs: number
      paused: boolean
      /** Frames lost so far (the computer fell behind): the page warns once it is above 0. */
      droppedFrames: number
    }
  | {
      kind: 'playback'
      /** The recording playing, or null for a single file. */
      recordingId: string | null
      positionMs: number
      paused: boolean
      /** It played to its end. */
      ended?: true
    }

type Listener = (frame: RecordingLiveFrame) => void

const listeners = new Set<Listener>()

/** Every live frame (about ten a second while something records or plays); returns the unsubscribe. */
export function onRecordingLive(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitRecordingLive(frame: RecordingLiveFrame): void {
  for (const listener of listeners) {
    try {
      listener(frame)
    } catch (error) {
      mixingLogger.error('A recording live listener failed', {
        error: String(error),
      })
    }
  }
}
