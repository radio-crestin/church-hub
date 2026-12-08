import { type RefObject, useEffect, useState } from 'react'

import { useShareStreamSource } from '../context/ShareStreamSourceContext'
import { playShareStream } from '../utils/playShareStream'

const RECONNECT_MS = 1000

export interface ShareVideoState {
  /** null until the sender says; false: the sharer sends JPEG only. */
  video: boolean | null
  /** A frame is on the canvas. */
  drawn: boolean
}

/**
 * Plays the share's stream (from the screen's ShareStreamSource) on
 * `canvasRef` while `enabled`, reconnecting if it drops while the share is
 * still on.
 */
export function useShareVideo(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  session: number | string,
  enabled: boolean,
): ShareVideoState {
  const source = useShareStreamSource()
  const [video, setVideo] = useState<boolean | null>(null)
  const [drawn, setDrawn] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    const open = enabled && canvas ? source.open(session, attempt) : null
    if (!canvas || !open) return
    let retry: ReturnType<typeof setTimeout> | undefined
    const stop = playShareStream(open, canvas, {
      onSource: setVideo,
      onFrame: () => setDrawn(true),
      onClose: () => {
        setDrawn(false)
        retry = setTimeout(() => setAttempt((n) => n + 1), RECONNECT_MS)
      },
    })
    return () => {
      clearTimeout(retry)
      stop()
    }
  }, [canvasRef, source, session, enabled, attempt])

  return { video, drawn }
}
