import { useState } from 'react'

import type { ServerPlayerState } from '../types'

/**
 * Whether the music bar shows. On a phone, only while music plays. On a
 * computer, while a track is loaded, playing or paused, until it is closed;
 * closed, it stays closed until playback starts again.
 */
export function useMusicBarShown(state: ServerPlayerState, isPhone: boolean) {
  const [closed, setClosed] = useState(false)
  const [wasPlaying, setWasPlaying] = useState(state.isPlaying)

  if (state.isPlaying !== wasPlaying) {
    setWasPlaying(state.isPlaying)
    if (state.isPlaying) setClosed(false)
  }

  const hasTrack = state.currentTrack !== null
  const shown = hasTrack && (isPhone ? state.isPlaying : !closed)

  return { shown, close: () => setClosed(true) }
}
