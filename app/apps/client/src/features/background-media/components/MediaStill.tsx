import { useEffect, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { MediaUnavailable } from './MediaUnavailable'
import {
  type BackgroundMediaKind,
  type MediaProblem,
  MediaProblemError,
} from '../service'
import { getMediaStill, type MediaStillPicture } from '../utils/getMediaStill'

const logger = createLogger('app:background-media')

const STILL_CLASS = 'absolute inset-0 h-full w-full'
const FIT_CLASS = {
  cover: 'object-cover',
  /** The whole picture on black, as the screens show a gallery file. */
  contain: 'bg-black object-contain',
}

interface MediaStillProps {
  kind: BackgroundMediaKind
  /** The file's stored URL (`/api/media/backgrounds/<id>`) */
  url: string
  opacity?: number
  fit?: keyof typeof FIT_CLASS
  testId?: string
}

/**
 * A small still of a background image or video, filling its (positioned)
 * parent. The one capture every thumbnail of the same file shares, instead of
 * a full media player or a full-size photo each. Until it arrives what is
 * behind shows through.
 *
 * A file with no still says why in its place (MediaUnavailable).
 *
 * An image wherever it can be: the browser hands every canvas on the page
 * over again with each frame, and forty of them took 20 ms of it.
 */
export function MediaStill({
  kind,
  url,
  opacity,
  fit = 'cover',
  testId,
}: MediaStillProps) {
  const [shown, setShown] = useState<{
    url: string
    picture: MediaStillPicture | null
    problem?: MediaProblem
  } | null>(null)

  useEffect(() => {
    let current = true
    getMediaStill(kind, url).then(
      (picture) => {
        if (current) setShown({ url, picture })
      },
      (error: unknown) => {
        logger.warn(`No still of the background ${kind} ${url}`, error)
        if (!current) return
        const problem =
          error instanceof MediaProblemError ? error.problem : 'broken'
        setShown({ url, picture: null, problem })
      },
    )
    return () => {
      current = false
    }
  }, [kind, url])

  if (shown?.url !== url) return null
  if (!shown.picture) {
    return <MediaUnavailable kind={kind} problem={shown.problem} size="tile" />
  }
  if (typeof shown.picture !== 'string') {
    return (
      <StillCanvas
        picture={shown.picture}
        opacity={opacity}
        fit={fit}
        testId={testId}
      />
    )
  }
  return (
    <img
      src={shown.picture}
      alt=""
      aria-hidden
      draggable={false}
      data-testid={testId}
      className={`${STILL_CLASS} ${FIT_CLASS[fit]}`}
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
  fit: keyof typeof FIT_CLASS
  testId?: string
}

function StillCanvas({ picture, opacity, fit, testId }: StillCanvasProps) {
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
      className={`${STILL_CLASS} ${FIT_CLASS[fit]}`}
      style={{ opacity }}
    />
  )
}
