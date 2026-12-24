import { useEffect, useRef } from 'react'

import { createLogger } from '~/utils/logger'
import type { BackgroundMediaKind } from '../service'
import { getMediaStill } from '../utils/getMediaStill'

const logger = createLogger('app:background-media')

interface MediaStillProps {
  kind: BackgroundMediaKind
  /** Resolved (absolute) URL of the file */
  src: string
  opacity?: number
  testId?: string
}

/**
 * A small still of a background image or video, filling its (positioned)
 * parent. Drawn from the one capture every thumbnail of the same file shares,
 * instead of a full media player or a full-size photo each. Until it arrives
 * what is behind shows through.
 */
export function MediaStill({ kind, src, opacity, testId }: MediaStillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let current = true
    getMediaStill(kind, src).then(
      (still) => {
        const canvas = canvasRef.current
        if (!current || !canvas) return
        canvas.width = still.width
        canvas.height = still.height
        canvas.getContext('2d')?.drawImage(still, 0, 0)
        canvas.dataset.ready = 'true'
      },
      (error: unknown) => {
        logger.warn(`No still of the background ${kind} ${src}`, error)
      },
    )
    return () => {
      current = false
    }
  }, [kind, src])

  return (
    <canvas
      // A new file starts on a blank canvas, never on the previous one's picture
      key={src}
      ref={canvasRef}
      data-testid={testId}
      aria-hidden
      className="absolute inset-0 h-full w-full object-cover"
      style={{ opacity }}
    />
  )
}
