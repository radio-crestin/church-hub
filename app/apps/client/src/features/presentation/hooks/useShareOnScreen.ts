import { useCallback, useMemo, useState } from 'react'

import type { TemporaryContent } from '../types'

/** The live screen share or web page, as one screen loads and shows it. */
export interface ShareOnScreen {
  /** Identifies the share (ScreenShareView's stream). */
  session: number
  /** The web page it is; absent for a screen share. */
  pageId?: string
  /** Its first frame is drawn on this screen, which now shows it. */
  shown: boolean
  /** Called by ScreenShareView once its first frame is drawn. */
  onFirstFrame: () => void
}

/**
 * The screen share, or web page, a screen loads behind what it shows: it switches to the
 * share only once the share's first frame is drawn on it, never to a black
 * or waiting screen. Null when no share is live (or `onScreen` is false).
 */
export function useShareOnScreen(
  live: TemporaryContent | null | undefined,
  onScreen: boolean,
): ShareOnScreen | null {
  const isShare = live?.type === 'screen_share' || live?.type === 'web_page'
  const session = onScreen && isShare ? live.data.startedAt : null
  const pageId = live?.type === 'web_page' ? live.data.pageId : undefined
  const [drawnSession, setDrawnSession] = useState<number | null>(null)
  const onFirstFrame = useCallback(() => setDrawnSession(session), [session])

  return useMemo(
    () =>
      session === null
        ? null
        : { session, pageId, shown: drawnSession === session, onFirstFrame },
    [session, pageId, drawnSession, onFirstFrame],
  )
}
