import { createLogger } from '~/utils/logger'
import { CONFIG, parseChunk, parseConfig, VIDEO } from './shareStreamMessages'

const logger = createLogger('app:screen-share:video')

/** Frames waiting to decode beyond which this screen is behind: skip ahead. */
const MAX_DECODE_QUEUE = 2

export interface ShareStreamEvents {
  /** Whether the sharer streams H.264 (false: show the MJPEG stream). */
  onSource: (video: boolean) => void
  /** A frame was drawn. */
  onFrame: () => void
  /** The socket closed (share ended, server restarted). */
  onClose: () => void
}

/** Whether this browser can play the H.264 stream. */
export function supportsShareVideo(): boolean {
  return typeof window !== 'undefined' && 'VideoDecoder' in window
}

/**
 * Plays the share's H.264 stream on `canvas`: each decoded frame is drawn
 * the moment it is ready (no buffering), and a screen that falls behind
 * skips to the next keyframe. Reports its size in device pixels, so the
 * sharer encodes no bigger than shown. Returns the function that stops it.
 */
export function playShareStream(
  url: string,
  canvas: HTMLCanvasElement,
  events: ShareStreamEvents,
): () => void {
  const context = canvas.getContext('2d', { alpha: false })
  const socket = new WebSocket(url)
  socket.binaryType = 'arraybuffer'
  let waitingForKey = true
  let stopped = false

  const send = (message: object) => {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify(message))
  }
  const skipToKeyframe = () => {
    waitingForKey = true
    send({ type: 'keyframe' })
  }

  const decoder = new VideoDecoder({
    output: (frame) => {
      if (!stopped && context) {
        if (canvas.width !== frame.displayWidth)
          canvas.width = frame.displayWidth
        if (canvas.height !== frame.displayHeight) {
          canvas.height = frame.displayHeight
        }
        context.drawImage(frame, 0, 0)
        events.onFrame()
      }
      frame.close()
    },
    error: (error) => {
      logger.warn('Decoder error, waiting for a keyframe', error)
      skipToKeyframe()
    },
  })

  const reportSize = () => {
    const box = canvas.getBoundingClientRect()
    const scale = window.devicePixelRatio || 1
    send({
      type: 'size',
      width: Math.round(box.width * scale),
      height: Math.round(box.height * scale),
    })
  }
  const observer = new ResizeObserver(reportSize)
  observer.observe(canvas)

  const onVideo = (message: Uint8Array) => {
    if (decoder.state !== 'configured') return
    const chunk = parseChunk(message)
    if (waitingForKey && !chunk.key) return
    if (!chunk.key && decoder.decodeQueueSize > MAX_DECODE_QUEUE) {
      logger.debug('Behind: skipping to the next keyframe')
      skipToKeyframe()
      return
    }
    decoder.decode(
      new EncodedVideoChunk({
        type: chunk.key ? 'key' : 'delta',
        timestamp: chunk.timestamp,
        data: chunk.data,
      }),
    )
    if (chunk.key) waitingForKey = false
  }

  socket.onopen = reportSize
  socket.onmessage = (event) => {
    if (typeof event.data === 'string') {
      const message = JSON.parse(event.data) as {
        type: string
        video?: boolean
      }
      if (message.type === 'source') events.onSource(message.video === true)
      return
    }
    const message = new Uint8Array(event.data as ArrayBuffer)
    if (message[0] === CONFIG) {
      const { config } = parseConfig(message)
      if (decoder.state === 'closed') return
      decoder.configure(config)
      waitingForKey = true
    } else if (message[0] === VIDEO) {
      onVideo(message)
    }
  }
  socket.onclose = () => {
    if (!stopped) events.onClose()
  }

  return () => {
    stopped = true
    observer.disconnect()
    socket.close()
    if (decoder.state !== 'closed') decoder.close()
  }
}
