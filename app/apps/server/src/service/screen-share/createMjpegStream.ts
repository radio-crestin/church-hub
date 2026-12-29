import { createLogger } from '../../utils/logger'

const logger = createLogger('screen-share')

export const MJPEG_BOUNDARY = 'frame'
const encoder = new TextEncoder()

/**
 * Opens the next part: its boundary and headers. A browser shows a part only
 * once the next part's headers arrive, so each frame is sent with them (not
 * left for the next frame to bring): it shows the moment it lands instead of
 * one frame late, and a share's first frame shows at all.
 */
const NEXT_PART = encoder.encode(
  `\r\n--${MJPEG_BOUNDARY}\r\nContent-Type: image/jpeg\r\n\r\n`,
)

type Viewer = ReadableStreamDefaultController<Uint8Array>

interface MjpegViewerOptions {
  /** It may see the picture only while that is on the screens. */
  guest?: boolean
  /** Looks after its right to watch: calls `end` once it is lost; returns the stop. */
  watch?: (end: () => void) => () => void
}

/** One picture stream (a screen share, a web page) for viewers of MJPEG. */
export function createMjpegStream() {
  const viewers = new Map<
    Viewer,
    { guest: boolean; stopWatching: () => void }
  >()
  let latestFrame: Uint8Array | null = null
  let viewersChanged: () => void = () => {}
  let jpegPublished: (jpeg: Uint8Array) => void = () => {}

  /** Screens watching the MJPEG stream (browsers without WebCodecs). */
  function mjpegViewerCount() {
    return viewers.size
  }

  /** The sharer sends JPEG only while someone watches MJPEG. */
  function onMjpegViewersChange(listener: () => void) {
    viewersChanged = listener
  }

  /** Each frame also goes to the relay's viewers that take JPEG in their stream. */
  function onJpegPublished(listener: (jpeg: Uint8Array) => void) {
    jpegPublished = listener
  }

  /** The share's latest frame, for a viewer that joins between frames. */
  const latestJpeg = () => latestFrame

  function forget(viewer: Viewer) {
    viewers.get(viewer)?.stopWatching()
    viewers.delete(viewer)
  }

  function send(viewer: Viewer, jpeg: Uint8Array) {
    // A viewer still reading the previous frame skips this one: only the
    // newest frame matters on a projector, never a backlog.
    if ((viewer.desiredSize ?? 1) <= 0) return
    try {
      viewer.enqueue(jpeg)
      viewer.enqueue(NEXT_PART)
    } catch (error) {
      logger.debug(`Dropping a closed viewer: ${error}`)
      forget(viewer)
      viewersChanged()
    }
  }

  /** Sends a frame to every open stream, and keeps it for streams opened later. */
  function publishFrame(jpeg: Uint8Array) {
    latestFrame = jpeg
    for (const viewer of viewers.keys()) send(viewer, jpeg)
    jpegPublished(jpeg)
  }

  /** The share as multipart/x-mixed-replace MJPEG, starting with the latest frame. */
  function openMjpegStream({
    guest = false,
    watch,
  }: MjpegViewerOptions = {}): Response {
    let controller: Viewer
    const stream = new ReadableStream<Uint8Array>(
      {
        start(c) {
          controller = c
          const end = () => closeWhere((viewer) => viewer === c)
          viewers.set(c, { guest, stopWatching: watch?.(end) ?? (() => {}) })
          // Bun sends the response headers only with the first chunk: opening
          // the first part flushes them now, so a viewer opened before the
          // share's first frame is connected and shows it the moment it lands.
          c.enqueue(NEXT_PART)
          logger.debug(`Viewer joined (${viewers.size} watching)`)
          if (latestFrame) send(c, latestFrame)
          viewersChanged()
        },
        cancel() {
          forget(controller)
          logger.debug(`Viewer left (${viewers.size} watching)`)
          viewersChanged()
        },
      },
      // One frame's two chunks may queue; more means the viewer is behind.
      { highWaterMark: 2 },
    )
    return new Response(stream, {
      headers: {
        'Content-Type': `multipart/x-mixed-replace; boundary=${MJPEG_BOUNDARY}`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
        Connection: 'keep-alive',
      },
    })
  }

  /** Ends every open stream and forgets the last frame (the share stopped). */
  function closeMjpegStreams() {
    latestFrame = null
    closeWhere(() => true)
  }

  /**
   * Drops the last frame, taken while only who works it could see it: whoever
   * joins now waits for the next.
   */
  function forgetFrame() {
    latestFrame = null
  }

  /** Ends the streams of those who may see it only while it is on the screens. */
  function closeMjpegGuests() {
    closeWhere((_, guest) => guest)
  }

  function closeWhere(matches: (viewer: Viewer, guest: boolean) => boolean) {
    for (const [viewer, { guest }] of viewers) {
      if (!matches(viewer, guest)) continue
      forget(viewer)
      try {
        viewer.close()
      } catch {
        // Already closed by the viewer.
      }
    }
    viewersChanged()
  }

  return {
    mjpegViewerCount,
    onMjpegViewersChange,
    onJpegPublished,
    latestJpeg,
    publishFrame,
    openMjpegStream,
    closeMjpegStreams,
    closeMjpegGuests,
    forgetFrame,
  }
}

export type MjpegStream = ReturnType<typeof createMjpegStream>
