import { useCallback, useMemo, useState } from 'react'

import type { TemporaryContent } from '../types'

/** The live screen share, as one screen loads and shows it. */
export interface ShareOnScreen {
  /** Identifies the share (ScreenShareView's stream). */
  session: number
  /** Its first frame is drawn on this screen, which now shows it. */
  shown: boolean
  /** Called by ScreenShareView once its first frame is drawn. */
  onFirstFrame: () => void
}

/**
 * The screen share a screen loads behind what it shows: it switches to the
 * share only once the share's first frame is drawn on it, never to a black
 * or waiting screen. Null when no share is live (or `onScreen` is false).
 */
export function useShareOnScreen(
  live: TemporaryContent | null | undefined,
  onScreen: boolean,
): ShareOnScreen | null {
  const session =
    onScreen && live?.type === 'screen_share' ? live.data.startedAt : null
  const [drawnSession, setDrawnSession] = useState<number | null>(null)
  const onFirstFrame = useCallback(() => setDrawnSession(session), [session])

  return useMemo(
    () =>
      session === null
        ? null
        : { session, shown: drawnSession === session, onFirstFrame },
    [session, drawnSession, onFirstFrame],
  )
}
