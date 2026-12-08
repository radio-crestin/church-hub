import type { ServerWebSocket } from 'bun'

import {
  mjpegViewerCount,
  onMjpegViewersChange,
  publishFrame,
} from './mjpeg-stream'
import { createLogger } from '../../utils/logger'
import type { WebSocketData } from '../../websocket'

/**
 * The share's video relay: the sharer's one ingest socket sends H.264 (and
 * JPEG for MJPEG viewers), every viewer socket receives the same messages
 * untouched. No decoding, no copies, no base64. A viewer that can't keep up
 * skips frames until the next keyframe instead of building a backlog.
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

type Socket = ServerWebSocket<WebSocketData>

interface Viewer {
  needsKeyframe: boolean
  width: number
  height: number
}

let ingest: Socket | null = null
let lastConfig: Uint8Array | null = null
let lastKeyframeBytes = 0
let lastCongestedAt = 0
const viewers = new Map<Socket, Viewer>()

export function isIngestConnected() {
  return ingest !== null
}

function toIngest(message: object) {
  ingest?.send(JSON.stringify(message))
}

function sendViewers() {
  let maxWidth = 0
  let maxHeight = 0
  for (const viewer of viewers.values()) {
    maxWidth = Math.max(maxWidth, viewer.width)
    maxHeight = Math.max(maxHeight, viewer.height)
  }
  toIngest({
    type: 'viewers',
    video: viewers.size,
    mjpeg: mjpegViewerCount(),
    maxWidth,
    maxHeight,
  })
}

onMjpegViewersChange(sendViewers)

/**
 * Tells every viewer whether H.264 comes (else they show the MJPEG stream):
 * not before the sharer connects, nor from a sharer without an H.264 encoder.
 */
function sendSource(socket?: Socket) {
  const video = ingest?.data.screenShareVideo === true
  const message = JSON.stringify({ type: 'source', video })
  for (const target of socket ? [socket] : viewers.keys()) target.send(message)
}

export function openIngest(socket: Socket) {
  if (ingest && ingest !== socket) ingest.close(1000, 'replaced')
  ingest = socket
  lastConfig = null
  for (const viewer of viewers.values()) viewer.needsKeyframe = true
  logger.info(
    `Sharer connected (${socket.data.screenShareVideo ? 'H.264' : 'JPEG only'})`,
  )
  sendViewers()
  sendSource()
}

export function closeIngest(socket: Socket) {
  if (ingest !== socket) return
  ingest = null
  lastConfig = null
  logger.info('Sharer disconnected')
  sendSource()
}

function requestKeyframe() {
  toIngest({ type: 'keyframe' })
}

function relayVideo(message: Uint8Array) {
  const key = ((message[1] ?? 0) & 1) === 1
  if (key) lastKeyframeBytes = message.byteLength
  let congested = false
  for (const [socket, viewer] of viewers) {
    if (viewer.needsKeyframe && !key) continue
    // Behind: drop this frame and everything up to the next keyframe.
    const limit = Math.max(BEHIND_BYTES, lastKeyframeBytes)
    if (socket.getBufferedAmount() > limit || socket.send(message) === 0) {
      viewer.needsKeyframe = true
      congested = true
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
  }
}

/** One binary message from the sharer. */
export function relayIngestMessage(socket: Socket, message: Uint8Array) {
  if (socket !== ingest) return
  switch (message[0]) {
    case CONFIG:
      lastConfig = message
      for (const viewer of viewers.keys()) viewer.send(message)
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
      sendSource()
      break
    default:
      logger.debug(`Unknown stream message kind ${message[0]}`)
  }
}

export function openViewer(socket: Socket) {
  viewers.set(socket, { needsKeyframe: true, width: 0, height: 0 })
  logger.debug(`Video viewer joined (${viewers.size} watching)`)
  sendSource(socket)
  if (lastConfig) socket.send(lastConfig)
  sendViewers()
  requestKeyframe()
}

/** A viewer's text message: its size in device pixels, so the stream fits it. */
export function viewerMessage(socket: Socket, text: string) {
  const viewer = viewers.get(socket)
  if (!viewer) return
  const message = JSON.parse(text) as {
    type?: string
    width?: number
    height?: number
  }
  if (message.type === 'size') {
    viewer.width = Math.max(0, Math.round(Number(message.width) || 0))
    viewer.height = Math.max(0, Math.round(Number(message.height) || 0))
    sendViewers()
  } else if (message.type === 'keyframe') {
    // The viewer's decoder failed: it waits for the next keyframe.
    viewer.needsKeyframe = true
    requestKeyframe()
  }
}

export function closeViewer(socket: Socket) {
  if (!viewers.delete(socket)) return
  logger.debug(`Video viewer left (${viewers.size} watching)`)
  sendViewers()
}

/** The share ended: closes the sharer's and every viewer's socket. */
export function closeRelay() {
  ingest?.close(1000, 'share ended')
  ingest = null
  lastConfig = null
  for (const socket of viewers.keys()) socket.close(1000, 'share ended')
  viewers.clear()
}
