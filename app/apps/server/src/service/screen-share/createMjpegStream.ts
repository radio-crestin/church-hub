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

interface Viewer {
  controller: ReadableStreamDefaultController<Uint8Array>
  guest: boolean
  stopWatching: () => void
  /** Out of the stream it watches now. */
  leave: () => void
}

interface MjpegViewerOptions {
  /** It may see the picture only while that is on the screens. */
  guest?: boolean
  /** Looks after its right to watch: calls `end` once it is lost; returns the stop. */
  watch?: (end: () => void) => () => void
}

/** One picture stream (a screen share, a web page) for viewers of MJPEG. */
export function createMjpegStream() {
  const viewers = new Set<Viewer>()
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

  function send(viewer: Viewer, jpeg: Uint8Array) {
    const { controller } = viewer
    // A viewer still reading the previous frame skips this one: only the
    // newest frame matters on a projector, never a backlog.
    if ((controller.desiredSize ?? 1) <= 0) return
    try {
      controller.enqueue(jpeg)
      controller.enqueue(NEXT_PART)
    } catch (error) {
      logger.debug(`Dropping a closed viewer: ${error}`)
      viewer.leave()
      viewer.stopWatching()
    }
  }

  /** A viewer watches this from now on, from its latest frame. */
  function takeMjpegViewer(viewer: Viewer) {
    viewers.add(viewer)
    viewer.leave = () => {
      viewers.delete(viewer)
      viewersChanged()
    }
    if (latestFrame) send(viewer, latestFrame)
    viewersChanged()
  }

  function close(viewer: Viewer) {
    viewer.leave()
    viewer.stopWatching()
    try {
      viewer.controller.close()
    } catch {
      // Already closed by the viewer.
    }
  }

  /** Sends a frame to every open stream, and keeps it for streams opened later. */
  function publishFrame(jpeg: Uint8Array) {
    latestFrame = jpeg
    for (const viewer of viewers) send(viewer, jpeg)
    jpegPublished(jpeg)
  }

  /** The share as multipart/x-mixed-replace MJPEG, starting with the latest frame. */
  function openMjpegStream({
    guest = false,
    watch,
  }: MjpegViewerOptions = {}): Response {
    let viewer: Viewer
    const stream = new ReadableStream<Uint8Array>(
      {
        start(controller) {
          viewer = {
            controller,
            guest,
            stopWatching: () => {},
            leave: () => {},
          }
          viewer.stopWatching = watch?.(() => close(viewer)) ?? (() => {})
          // Bun sends the response headers only with the first chunk: opening
          // the first part flushes them now, so a viewer opened before the
          // share's first frame is connected and shows it the moment it lands.
          controller.enqueue(NEXT_PART)
          takeMjpegViewer(viewer)
          logger.debug(`Viewer joined (${viewers.size} watching)`)
        },
        cancel() {
          viewer.leave()
          viewer.stopWatching()
          logger.debug(`Viewer left (${viewers.size} watching)`)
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
    for (const viewer of [...viewers]) close(viewer)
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
    for (const viewer of guests()) close(viewer)
  }

  /**
   * Those same viewers watch another picture from now on, in the stream they
   * have open: a browser never says that such a picture ended.
   */
  function moveMjpegGuests(to: Pick<MjpegStream, 'takeMjpegViewer'>) {
    for (const viewer of guests()) {
      viewer.leave()
      to.takeMjpegViewer(viewer)
    }
  }

  const guests = () => [...viewers].filter(({ guest }) => guest)

  return {
    mjpegViewerCount,
    onMjpegViewersChange,
    onJpegPublished,
    latestJpeg,
    publishFrame,
    openMjpegStream,
    closeMjpegStreams,
    closeMjpegGuests,
    moveMjpegGuests,
    takeMjpegViewer,
    forgetFrame,
  }
}

export type MjpegStream = ReturnType<typeof createMjpegStream>
