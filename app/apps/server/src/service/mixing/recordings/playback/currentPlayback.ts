import type { PlaybackState } from './types'
import { emitMixingEvent } from '../../mixingEvents'

/** The playback running in this server (one console, one playback at a time). */
let current: PlaybackState | null = null

export function getPlayback(): PlaybackState | null {
  return current
}

/** Keeps what plays now, and tells every page (`playback`) when it is another one, or plays, pauses or ends. */
export function setPlayback(state: PlaybackState | null): void {
  const before = current
  current = state
  if (before?.id !== state?.id || before?.status !== state?.status) {
    emitMixingEvent({ type: 'playback' })
  }
}
