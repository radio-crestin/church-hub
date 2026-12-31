import type { ServerWebSocket } from 'bun'

import type { MjpegStream } from './createMjpegStream'
import { createLogger } from '../../utils/logger'
import type { WebSocketData } from '../../websocket'

/**
 * A video relay (a screen share's, a web page's): the sharer's one ingest socket sends H.264 (and
 * JPEG for MJPEG viewers), every viewer (a screen's websocket, a shared
 * screen viewer's data channel) receives the same messages untouched. No
 * decoding, no copies, no base64. A viewer that can't keep up skips frames
 * until the next keyframe instead of building a backlog.
 *
 * Wire format (binary, first byte the kind) in the Rust sharer's
 * stream/messages.rs: 1 config (avcC), 2 video (one access unit), 3 JPEG,
 * 4 no video (its H.264 encoder failed: JPEG only from now on).
 */

const logger = createLogger('screen-share')

const CONFIG = 1
const VIDEO = 2
const JPEG = 3
const NO_VIDEO = 4

/** Buffered bytes beyond which a viewer is behind (besides a keyframe in flight). */
const BEHIND_BYTES = 256 * 1024
const CONGESTED_EVERY_MS = 1_000
/** Remote viewers ask for keyframes at most this often, all together. */
const REMOTE_KEYFRAME_EVERY_MS = 2_000
/** A remote viewer never makes the sharer encode bigger than this. */
const REMOTE_MAX_WIDTH = 1920
const REMOTE_MAX_HEIGHT = 1080

type Socket = ServerWebSocket<WebSocketData>

/** Where the stream goes: a screen's websocket, a viewer's data channel. */
export interface StreamSink {
  /** False: not sent (closed, or its buffer is full). */
  send: (message: Uint8Array | string) => boolean
  /** Bytes queued, not yet sent. */
  bufferedAmount: () => number
  close: () => void
}

export interface SinkOptions {
  /**
   * A shared screen's viewer, not one of the church's screens: it never
   * lowers the bitrate the screens get, nor asks for more than 1080p.
   */
  remote: boolean
  /** It decodes H.264; else it takes JPEG frames. */
  h264: boolean
  /** JPEG frames go in its stream (it has no MJPEG stream of its own). */
  jpegInBand: boolean
  /**
   * It asks for each JPEG frame once it drew the last (`next`): behind a
   * tunnel, its own buffer never says how far behind it is.
   */
  asksForJpeg?: boolean
  /** It may see the picture only while that is on the screens. */
  guest?: boolean
}

interface Viewer extends SinkOptions {
  /** It drew the last JPEG frame sent, or got none yet. */
  readyForJpeg: boolean
  /** The last JPEG frame sent. */
  sentJpeg: Uint8Array | null
  needsKeyframe: boolean
  width: number
  height: number
}

/** A screen's websocket: H.264, else it opens the MJPEG stream itself. */
const SCREEN: SinkOptions = { remote: false, h264: true, jpegInBand: false }

/** One video relay; its JPEG frames go to `mjpeg` too. */
export function createStreamRelay(mjpeg: MjpegStream) {
  const {
    latestJpeg,
    mjpegViewerCount,
    onJpegPublished,
    onMjpegViewersChange,
    publishFrame,
  } = mjpeg
  let ingest: Socket | null = null
  let lastConfig: Uint8Array | null = null
  let lastKeyframeBytes = 0
  let lastCongestedAt = 0
  let lastRemoteKeyframeAt = 0
  const viewers = new Map<StreamSink, Viewer>()

  function isIngestConnected() {
    return ingest !== null
  }

  const sharerSendsH264 = () => ingest?.data.screenShareVideo === true

  /** JPEG frames go in this viewer's stream: it can't have H.264 now. */
  const takesJpeg = (viewer: Viewer) =>
    viewer.jpegInBand && (!viewer.h264 || !sharerSendsH264())

  function toIngest(message: object) {
    ingest?.send(JSON.stringify(message))
  }

  function sendViewers() {
    let maxWidth = 0
    let maxHeight = 0
    let video = 0
    let jpeg = 0
    for (const viewer of viewers.values()) {
      if (viewer.h264) video++
      if (takesJpeg(viewer)) jpeg++
      maxWidth = Math.max(maxWidth, viewer.width)
      maxHeight = Math.max(maxHeight, viewer.height)
    }
    toIngest({
      type: 'viewers',
      video,
      mjpeg: mjpegViewerCount() + jpeg,
      maxWidth,
      maxHeight,
    })
  }

  onMjpegViewersChange(sendViewers)
  onJpegPublished(relayJpeg)

  /**
   * Tells every viewer whether H.264 comes (else they show the MJPEG stream):
   * not before the sharer connects, nor from a sharer without an H.264 encoder.
   */
  function sendSource(sink?: StreamSink) {
    const message = JSON.stringify({ type: 'source', video: sharerSendsH264() })
    for (const target of sink ? [sink] : viewers.keys()) target.send(message)
  }

  /** The sharer's sending changed: viewers learn it, the sharer what to send. */
  function sourceChanged() {
    sendViewers()
    sendSource()
  }

  function openIngest(socket: Socket) {
    if (ingest && ingest !== socket) ingest.close(1000, 'replaced')
    ingest = socket
    lastConfig = null
    for (const viewer of viewers.values()) viewer.needsKeyframe = true
    logger.info(
      `Sharer connected (${socket.data.screenShareVideo ? 'H.264' : 'JPEG only'})`,
    )
    sourceChanged()
  }

  function closeIngest(socket: Socket) {
    if (ingest !== socket) return
    ingest = null
    lastConfig = null
    logger.info('Sharer disconnected')
    sourceChanged()
  }

  function requestKeyframe() {
    toIngest({ type: 'keyframe' })
  }

  /** A remote viewer's keyframe: asked for only so often, all of them together. */
  function requestRemoteKeyframe() {
    const now = Date.now()
    if (now - lastRemoteKeyframeAt < REMOTE_KEYFRAME_EVERY_MS) return
    lastRemoteKeyframeAt = now
    requestKeyframe()
  }

  function relayVideo(message: Uint8Array) {
    const key = ((message[1] ?? 0) & 1) === 1
    if (key) lastKeyframeBytes = message.byteLength
    let congested = false
    let remoteBehind = false
    for (const [sink, viewer] of viewers) {
      if (!viewer.h264 || (viewer.needsKeyframe && !key)) continue
      // Behind: drop this frame and everything up to the next keyframe.
      const limit = Math.max(BEHIND_BYTES, lastKeyframeBytes)
      if (sink.bufferedAmount() > limit || !sink.send(message)) {
        viewer.needsKeyframe = true
        if (viewer.remote) remoteBehind = true
        else congested = true
        continue
      }
      if (key) viewer.needsKeyframe = false
    }
    const now = Date.now()
    if (congested && now - lastCongestedAt > CONGESTED_EVERY_MS) {
      lastCongestedAt = now
      logger.debug('A viewer is behind: frames dropped')
      toIngest({ type: 'congested' })
      requestKeyframe()
    } else if (remoteBehind) {
      requestRemoteKeyframe()
    }
  }

  /** A JPEG frame (the sharer's, or a browser sharer's POST) to in-band viewers. */
  function relayJpeg(jpeg: Uint8Array) {
    let message: Uint8Array | null = null
    for (const [sink, viewer] of viewers) {
      if (!takesJpeg(viewer) || viewer.sentJpeg === jpeg) continue
      // Still sending or drawing the last one: only the newest frame matters.
      if (viewer.asksForJpeg && !viewer.readyForJpeg) continue
      if (sink.bufferedAmount() > BEHIND_BYTES) continue
      if (!message) {
        message = new Uint8Array(1 + jpeg.byteLength)
        message[0] = JPEG
        message.set(jpeg, 1)
      }
      viewer.readyForJpeg = false
      viewer.sentJpeg = jpeg
      sink.send(message)
    }
  }

  /** One binary message from the sharer. */
  function relayIngestMessage(socket: Socket, message: Uint8Array) {
    if (socket !== ingest) return
    switch (message[0]) {
      case CONFIG:
        lastConfig = message
        for (const [sink, viewer] of viewers) {
          if (viewer.h264) sink.send(message)
        }
        break
      case VIDEO:
        relayVideo(message)
        break
      case JPEG:
        publishFrame(message.subarray(1))
        break
      case NO_VIDEO:
        logger.warning('The sharer has no H.264 after all: JPEG only')
        socket.data.screenShareVideo = false
        sourceChanged()
        break
      default:
        logger.debug(`Unknown stream message kind ${message[0]}`)
    }
  }

  function openViewer(sink: StreamSink, options: Partial<SinkOptions> = {}) {
    const viewer: Viewer = {
      ...SCREEN,
      ...options,
      readyForJpeg: true,
      sentJpeg: null,
      needsKeyframe: true,
      width: 0,
      height: 0,
    }
    viewers.set(sink, viewer)
    logger.debug(`Video viewer joined (${viewers.size} watching)`)
    sendSource(sink)
    if (lastConfig && viewer.h264) sink.send(lastConfig)
    const jpeg = takesJpeg(viewer) ? latestJpeg() : null
    sendViewers()
    if (jpeg) relayJpeg(jpeg)
    if (viewer.remote) requestRemoteKeyframe()
    else requestKeyframe()
  }

  /** A viewer's text message: its size in device pixels, so the stream fits it; ready for the next JPEG frame; a keyframe needed. */
  function viewerMessage(sink: StreamSink, text: string) {
    const viewer = viewers.get(sink)
    if (!viewer) return
    const message = JSON.parse(text) as {
      type?: string
      width?: number
      height?: number
    }
    if (message.type === 'size') {
      const width = Math.max(0, Math.round(Number(message.width) || 0))
      const height = Math.max(0, Math.round(Number(message.height) || 0))
      viewer.width = viewer.remote ? Math.min(width, REMOTE_MAX_WIDTH) : width
      viewer.height = viewer.remote
        ? Math.min(height, REMOTE_MAX_HEIGHT)
        : height
      sendViewers()
    } else if (message.type === 'next') {
      viewer.readyForJpeg = true
      const jpeg = latestJpeg()
      if (jpeg) relayJpeg(jpeg)
    } else if (message.type === 'keyframe') {
      // The viewer's decoder failed: it waits for the next keyframe.
      viewer.needsKeyframe = true
      if (viewer.remote) requestRemoteKeyframe()
      else requestKeyframe()
    }
  }

  function closeViewer(sink: StreamSink) {
    if (!viewers.delete(sink)) return
    logger.debug(`Video viewer left (${viewers.size} watching)`)
    sendViewers()
  }

  /** Viewers watching from a shared screen's link now. */
  const remoteViewerCount = () =>
    [...viewers.values()].filter((viewer) => viewer.remote).length

  /** Viewers that may see it only while it is on the screens go. */
  const closeGuests = () => closeWhere(({ guest }) => guest === true)

  /** All but who works what it shows go: they get another stream from now on. */
  const closeScreens = () =>
    closeWhere(({ guest, remote }) => guest === true || remote === true)

  function closeWhere(matches: (viewer: Viewer) => boolean) {
    for (const [sink, viewer] of viewers) {
      if (!matches(viewer)) continue
      sink.close()
      viewers.delete(sink)
    }
    sendViewers()
  }

  /** The share ended: closes the sharer's and every viewer's connection. */
  function closeRelay() {
    ingest?.close(1000, 'share ended')
    ingest = null
    lastConfig = null
    for (const sink of viewers.keys()) sink.close()
    viewers.clear()
  }

  return {
    isIngestConnected,
    openIngest,
    closeIngest,
    relayIngestMessage,
    openViewer,
    viewerMessage,
    closeViewer,
    closeGuests,
    closeScreens,
    remoteViewerCount,
    closeRelay,
  }
}

export type StreamRelay = ReturnType<typeof createStreamRelay>
