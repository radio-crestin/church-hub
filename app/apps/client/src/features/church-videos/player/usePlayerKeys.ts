import type { KeyboardEvent } from 'react'

import type { PlayerActions } from './PlayerControls'
import type { Playback } from './usePlayback'

const SKIP_SECONDS = 10

/** The keys people know from other players, while the player has the focus. */
export function usePlayerKeys(playback: Playback, actions: PlayerActions) {
  const keys: Record<string, () => void> = {
    ' ': actions.togglePlay,
    k: actions.togglePlay,
    f: actions.toggleFullscreen,
    m: () => actions.setMuted(!playback.muted),
    c: actions.toggleCaptions,
    ArrowLeft: () => actions.seek(playback.time - SKIP_SECONDS),
    ArrowRight: () => actions.seek(playback.time + SKIP_SECONDS),
  }
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { target } = event
    // A slider has its own arrows, a button and a link their own space.
    if (target instanceof HTMLInputElement && event.key.startsWith('Arrow'))
      return
    if (
      event.key === ' ' &&
      target instanceof Element &&
      target.closest('button, a')
    )
      return
    const act = keys[event.key]
    if (!act) return
    event.preventDefault()
    act()
  }
}
