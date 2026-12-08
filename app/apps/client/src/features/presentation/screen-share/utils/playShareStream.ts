import { createLogger } from '~/utils/logger'
import type { OpenShareStream } from './shareStreamConnection'
import {
  CONFIG,
  JPEG,
  parseChunk,
  parseConfig,
  VIDEO,
} from './shareStreamMessages'

const logger = createLogger('app:screen-share:video')

/** Frames waiting to decode beyond which this screen is behind: skip ahead. */
const MAX_DECODE_QUEUE = 2

export interface ShareStreamEvents {
  /** Whether the sharer streams H.264 (false: show the MJPEG stream). */
  onSource: (video: boolean) => void
  /** A frame was drawn. */
  onFrame: () => void
  /** The connection closed (share ended, server restarted). */
  onClose: () => void
}

/** Whether this browser can play the H.264 stream. */
export function supportsShareVideo(): boolean {
  return typeof window !== 'undefined' && 'VideoDecoder' in window
}

/** Draws `source` on `canvas`, sized to it. */
function drawOn(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
) {
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  context.drawImage(source, 0, 0)
}

/**
 * Plays the share's stream on `canvas`: each decoded H.264 frame is drawn
 * the moment it is ready (no buffering), and a screen that falls behind
 * skips to the next keyframe; JPEG frames, when the stream carries them,
 * are drawn as they come, newest only. Reports its size in device pixels,
 * so the sharer encodes no bigger than shown. Returns the function that
 * stops it.
 */
export function playShareStream(
  open: OpenShareStream,
  canvas: HTMLCanvasElement,
  events: ShareStreamEvents,
): () => void {
  const context = canvas.getContext('2d', { alpha: false })
  let waitingForKey = true
  let stopped = false
  let jpegsReceived = 0
  let jpegsDrawn = 0

  const decoder = supportsShareVideo()
    ? new VideoDecoder({
        output: (frame) => {
          if (!stopped && context) {
            drawOn(
              canvas,
              context,
              frame,
              frame.displayWidth,
              frame.displayHeight,
            )
            events.onFrame()
          }
          frame.close()
        },
        error: (error) => {
          logger.warn('Decoder error, waiting for a keyframe', error)
          skipToKeyframe()
        },
      })
    : null

  const connection = open({
    onOpen: () => reportSize(),
    onText: (text) => {
      const message = JSON.parse(text) as { type: string; video?: boolean }
      if (message.type === 'source') events.onSource(message.video === true)
    },
    onBinary: (message) => {
      if (message[0] === CONFIG) onConfig(message)
      else if (message[0] === VIDEO) onVideo(message)
      else if (message[0] === JPEG) void onJpeg(message)
    },
    onClose: () => {
      if (!stopped) events.onClose()
    },
  })

  const send = (message: object) => connection.send(JSON.stringify(message))

  function skipToKeyframe() {
    waitingForKey = true
    send({ type: 'keyframe' })
  }

  function reportSize() {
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

  function onConfig(message: Uint8Array) {
    if (!decoder || decoder.state === 'closed') return
    decoder.configure(parseConfig(message).config)
    waitingForKey = true
  }

  function onVideo(message: Uint8Array) {
    if (decoder?.state !== 'configured') return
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

  async function onJpeg(message: Uint8Array) {
    const order = ++jpegsReceived
    const bitmap = await createImageBitmap(
      new Blob([message.slice(1)], { type: 'image/jpeg' }),
    ).catch((error: unknown) => {
      logger.debug('JPEG frame not decoded', error)
      return null
    })
    if (!bitmap) return
    // A newer frame was drawn meanwhile: this one is stale.
    if (!stopped && context && order > jpegsDrawn) {
      jpegsDrawn = order
      drawOn(canvas, context, bitmap, bitmap.width, bitmap.height)
      events.onFrame()
    }
    bitmap.close()
  }

  return () => {
    stopped = true
    observer.disconnect()
    connection.close()
    if (decoder && decoder.state !== 'closed') decoder.close()
  }
}
