import type { PlaybackState } from './types'

/** The playback running in this server (one console, one playback at a time). */
let current: PlaybackState | null = null

export function getPlayback(): PlaybackState | null {
  return current
}

export function setPlayback(state: PlaybackState | null): void {
  current = state
}
