import { useEffect, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'
import type { BackgroundMediaKind } from '../service'
import { getMediaStill, type MediaStillPicture } from '../utils/getMediaStill'

const logger = createLogger('app:background-media')

const STILL_CLASS = 'absolute inset-0 h-full w-full object-cover'

interface MediaStillProps {
  kind: BackgroundMediaKind
  /** Resolved (absolute) URL of the file */
  src: string
  opacity?: number
  testId?: string
}

/**
 * A small still of a background image or video, filling its (positioned)
 * parent. The one capture every thumbnail of the same file shares, instead of
 * a full media player or a full-size photo each. Until it arrives what is
 * behind shows through.
 *
 * An image wherever it can be: the browser hands every canvas on the page
 * over again with each frame, and forty of them took 20 ms of it.
 */
export function MediaStill({ kind, src, opacity, testId }: MediaStillProps) {
  const [shown, setShown] = useState<{
    src: string
    picture: MediaStillPicture
  } | null>(null)

  useEffect(() => {
    let current = true
    getMediaStill(kind, src).then(
      (picture) => {
        if (current) setShown({ src, picture })
      },
      (error: unknown) => {
        logger.warn(`No still of the background ${kind} ${src}`, error)
      },
    )
    return () => {
      current = false
    }
  }, [kind, src])

  if (shown?.src !== src) return null
  if (typeof shown.picture !== 'string') {
    return (
      <StillCanvas picture={shown.picture} opacity={opacity} testId={testId} />
    )
  }
  return (
    <img
      src={shown.picture}
      alt=""
      aria-hidden
      draggable={false}
      data-testid={testId}
      className={STILL_CLASS}
      style={{ opacity }}
      onLoad={(event) => {
        event.currentTarget.dataset.ready = 'true'
      }}
    />
  )
}

interface StillCanvasProps {
  picture: HTMLCanvasElement
  opacity?: number
  testId?: string
}

function StillCanvas({ picture, opacity, testId }: StillCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = picture.width
    canvas.height = picture.height
    canvas.getContext('2d')?.drawImage(picture, 0, 0)
    canvas.dataset.ready = 'true'
  }, [picture])

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      aria-hidden
      className={STILL_CLASS}
      style={{ opacity }}
    />
  )
}
