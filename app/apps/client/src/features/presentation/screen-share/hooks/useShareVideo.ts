import { type RefObject, useEffect, useState } from 'react'

import { screenShareSocketUrl } from '../service/screenShareApi'
import { playShareStream } from '../utils/playShareStream'

const RECONNECT_MS = 1000

export interface ShareVideoState {
  /** null until the server says; false: the sharer sends JPEG only (MJPEG). */
  video: boolean | null
  /** A frame is on the canvas. */
  drawn: boolean
}

/**
 * Plays the share's H.264 stream on `canvasRef` while `enabled`,
 * reconnecting if the socket drops while the share is still on.
 */
export function useShareVideo(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  session: number | string,
  enabled: boolean,
): ShareVideoState {
  const [video, setVideo] = useState<boolean | null>(null)
  const [drawn, setDrawn] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    const url = screenShareSocketUrl(session)
    if (!enabled || !canvas || !url) return
    let retry: ReturnType<typeof setTimeout> | undefined
    const stop = playShareStream(`${url}&attempt=${attempt}`, canvas, {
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
  }, [canvasRef, session, enabled, attempt])

  return { video, drawn }
}
