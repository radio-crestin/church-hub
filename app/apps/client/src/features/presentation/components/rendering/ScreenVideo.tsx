import { useEffect, useRef, useState } from 'react'

import { MediaUnavailable } from '~/features/background-media/components/MediaUnavailable'
import { useMediaUrl } from '~/features/background-media/hooks/useMediaUrl'
import { createLogger } from '~/utils/logger'

const logger = createLogger('app:screen-video')

interface ScreenVideoProps {
  /** The video's stored URL (`/api/media/backgrounds/<id>`) */
  url: string
  /** Only the main displays play its sound; previews and the others are muted. */
  withSound: boolean
  /** Plays again from the start until the step changes. */
  loop: boolean
  /** When it was put up (epoch ms): a screen opened later starts it there. */
  startedAt?: number
}

/** Behind by more than this, a screen catches up with the others. */
const CATCH_UP_S = 2

/**
 * Where a video put up `startedAt` plays now, if this screen is behind
 * (reloaded, or a shared screen's viewer opened midway); null otherwise.
 */
function catchUpTime(
  video: HTMLVideoElement,
  startedAt: number | undefined,
  loop: boolean,
): number | null {
  const elapsed = startedAt ? (Date.now() - startedAt) / 1000 : 0
  if (elapsed < CATCH_UP_S || !Number.isFinite(video.duration)) return null
  return loop ? elapsed % video.duration : Math.min(elapsed, video.duration)
}

/**
 * A presentation's video item, full screen over the background, once (the
 * presentation moves on when it ends) or looping: from its start, or a
 * screen opened later from where the others are.
 */
export function ScreenVideo({
  url,
  withSound,
  loop,
  startedAt,
}: ScreenVideoProps) {
  const { src, unavailable } = useMediaUrl(url)
  const [failed, setFailed] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video || !src || video.ended) return
    // On a page left and come back to, it was paused meanwhile.
    const time = video.paused ? catchUpTime(video, startedAt, loop) : null
    if (time !== null) video.currentTime = time
    video.muted = !withSound
    video.play().catch((error: unknown) => {
      // A browser may refuse sound without a click first: play it muted.
      logger.debug(`Video did not start with sound: ${src}`, error)
      video.muted = true
      video.play().catch((e: unknown) => logger.warn('Video did not start', e))
    })
  }, [src, withSound])

  if (unavailable || (src && failed === src)) {
    return (
      <MediaUnavailable kind="video" problem={unavailable ?? 'unsupported'} />
    )
  }
  if (!src) return null
  return (
    <video
      key={src}
      onError={() => setFailed(src)}
      onLoadedMetadata={(event) => {
        const time = catchUpTime(event.currentTarget, startedAt, loop)
        if (time !== null) event.currentTarget.currentTime = time
      }}
      ref={videoRef}
      data-testid="screen-video"
      src={src}
      autoPlay
      loop={loop}
      playsInline
      preload="auto"
      className="absolute inset-0 h-full w-full bg-black object-contain"
    />
  )
}
