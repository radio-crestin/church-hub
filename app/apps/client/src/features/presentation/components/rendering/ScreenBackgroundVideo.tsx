import { useEffect, useRef, useState } from 'react'

import { themeVideoStill } from '~/features/background-media/utils/themeVideoStill'
import { createLogger } from '~/utils/logger'

const logger = createLogger('app:screen-background')

/** How soon a theme's video that wasn't there is asked for again. */
const RETRY_MS = 3000

interface ScreenBackgroundVideoProps {
  /** Resolved (absolute) video URL */
  src: string
  opacity: number
}

/**
 * The looping, muted video behind a screen's text. Keyed by `src` alone, so it
 * keeps playing across slide changes and across content types (song, first and
 * last slide) that share the same video.
 *
 * A theme's video shows its still until it plays. A season's moving
 * background may still be on its way to the church PC (which answers 503
 * and downloads it), so a theme's is asked for again until it comes.
 */
export function ScreenBackgroundVideo({
  src,
  opacity,
}: ScreenBackgroundVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const poster = themeVideoStill(src)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    if (!missing) return
    const timer = setTimeout(() => setMissing(false), RETRY_MS)
    return () => clearTimeout(timer)
  }, [missing])

  // React's `muted` prop is not reflected as an attribute before autoplay is
  // evaluated, so the autoplay policy can still block playback: mute the
  // element itself and start it explicitly.
  useEffect(() => {
    const video = videoRef.current
    if (!video || missing) return
    if (video.error) video.load()
    video.muted = true
    video.defaultMuted = true
    video.play().catch((error: unknown) => {
      logger.debug(`Background video did not start: ${src}`, error)
    })
  }, [src, missing])

  return (
    <video
      key={src}
      ref={videoRef}
      data-testid="screen-background-video"
      src={src}
      poster={poster ?? undefined}
      onError={poster ? () => setMissing(true) : undefined}
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
      aria-hidden
      className="absolute inset-0 h-full w-full object-cover"
      style={{ opacity }}
    />
  )
}
