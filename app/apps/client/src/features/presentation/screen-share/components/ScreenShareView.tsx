import { useEffect, useMemo, useRef, useState } from 'react'

import type { Constraint, VideoElementConfig } from '../../types'
import { useShareStreamSource } from '../context/ShareStreamSourceContext'
import { useGpuShareSurface } from '../hooks/useGpuShareSurface'
import { useShareVideo } from '../hooks/useShareVideo'
import { screenShareStreamUrl } from '../service/screenShareApi'
import { supportsShareVideo } from '../utils/playShareStream'

function toCssEdge(constraint: Constraint): string | undefined {
  return constraint.enabled
    ? `${constraint.value}${constraint.unit}`
    : undefined
}

/**
 * A removed <img> may keep its MJPEG download open until it is garbage
 * collected: the server would keep counting it as a viewer (and the sharer
 * keep making JPEGs). Emptying its src ends the download at once.
 */
function releaseStreamOnUnmount(image: HTMLImageElement | null) {
  if (!image) return
  return () => {
    image.src = ''
  }
}

interface ScreenShareViewProps {
  /** Identifies this share, so a new share opens a new stream. */
  session: number | string
  /** The screen's position, size and fit for the share. */
  videoElement?: VideoElementConfig
  /** A desktop projector window: Rust may draw the share with the GPU. */
  nativeWindow?: boolean
  /** Loading behind what the screen shows, until its first frame is drawn. */
  hidden?: boolean
  /** The share's first frame is drawn: the screen can switch to it. */
  onFirstFrame?: () => void
}

/**
 * The shared screen, placed by the screen's settings: drawn by the GPU in a
 * desktop projector window when it can, else the H.264 stream decoded with
 * WebCodecs on a canvas, else (no WebCodecs, or a sharer sending JPEG only)
 * the MJPEG stream in an <img>, unless the stream carries the JPEG frames
 * itself (ShareStreamSource), drawn on the canvas too. Mounted `hidden` behind the screen's content,
 * it says when its first frame is drawn, so the screen switches straight to it.
 */
export function ScreenShareView({
  session,
  videoElement,
  nativeWindow = false,
  hidden = false,
  onFirstFrame,
}: ScreenShareViewProps) {
  const surfaceRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const objectFit = videoElement?.objectFit ?? 'contain'
  const gpu = useGpuShareSurface(surfaceRef, nativeWindow, objectFit)
  // A stream carrying its own JPEG frames always draws on the canvas.
  const { jpegInBand } = useShareStreamSource()
  const canPlayVideo = !gpu && (jpegInBand || supportsShareVideo())
  const { video, drawn } = useShareVideo(canvasRef, session, canPlayVideo)
  const showMjpeg = !gpu && !jpegInBand && (!canPlayVideo || video === false)
  // A dropped MJPEG stream (server restart, network) reconnects on a new URL.
  const [attempt, setAttempt] = useState(0)
  const [mjpegLoaded, setMjpegLoaded] = useState(false)
  const showing = gpu || (showMjpeg ? mjpegLoaded : drawn)

  useEffect(() => {
    if (showing) onFirstFrame?.()
  }, [showing, onFirstFrame])

  const containerStyle = useMemo(() => {
    if (!videoElement) return { inset: 0 }
    const { constraints } = videoElement
    return {
      left: toCssEdge(constraints.left),
      right: toCssEdge(constraints.right),
      top: toCssEdge(constraints.top),
      bottom: toCssEdge(constraints.bottom),
    }
  }, [videoElement])

  const surfaceStyle = videoElement
    ? {
        width: `${videoElement.size.width}${videoElement.size.widthUnit}`,
        height: `${videoElement.size.height}${videoElement.size.heightUnit}`,
      }
    : { width: '100%', height: '100%' }

  return (
    <div
      className={`absolute bg-black flex items-center justify-center overflow-hidden ${hidden ? 'invisible' : ''}`}
      style={containerStyle}
      aria-hidden={hidden || undefined}
      data-testid="screen-share-view"
    >
      <div
        ref={surfaceRef}
        className="relative"
        style={surfaceStyle}
        data-renderer={gpu ? 'gpu' : showMjpeg ? 'stream' : 'video'}
      >
        {canPlayVideo && (
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full"
            // Never `visible`: that would show it through a hidden view.
            style={{ objectFit, visibility: showMjpeg ? 'hidden' : undefined }}
          />
        )}
        {showMjpeg && (
          <img
            key={attempt}
            ref={releaseStreamOnUnmount}
            src={`${screenShareStreamUrl(session)}&attempt=${attempt}`}
            alt=""
            className="absolute inset-0 w-full h-full"
            style={{ objectFit }}
            onLoad={() => setMjpegLoaded(true)}
            onError={() => {
              setMjpegLoaded(false)
              setTimeout(() => setAttempt((n) => n + 1), 1000)
            }}
          />
        )}
      </div>
    </div>
  )
}
