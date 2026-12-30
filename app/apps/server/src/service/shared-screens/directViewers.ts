import { type RTCDataChannel, RTCPeerConnection } from 'werift'

import type { SharedScreenFrame } from './buildSnapshot'
import {
  attachDirectVideo,
  closeDirectVideo,
  VIDEO_CHANNEL,
} from './directVideo'
import { latestFrame } from './latestFrames'
import type { DirectMessage, WatchRequest } from './types'
import { log } from '../../utils/fileLogger'
import { withoutLanCandidates } from '../lan-access'
import { createUnframer, sendFramed } from '../remote-access/framing'
import { closeWhenGone } from '../signaling/closeWhenGone'
import { ICE_SERVERS, type IceServer } from '../signaling/iceServers'
import { toWeriftConfig } from '../signaling/toWeriftConfig'

const logger = {
  info: (msg: string, data?: unknown) =>
    log('shared-screens', 'info', msg, data),
  warn: (msg: string, data?: unknown) =>
    log('shared-screens', 'warn', msg, data),
}

/**
 * Viewers this PC serves itself, over WebRTC; the others watch through the
 * relay, so the PC's load stays flat however many watch (T-3028).
 */
export const MAX_DIRECT_VIEWERS = 5
/** ICE gathering rarely takes longer; past it the partial answer still works. */
const GATHER_MS = 2500
/** A direct viewer that hears nothing for 12 s goes back to the relay. */
const PING_MS = 4000
/** Connections a viewer opened without saying what it watches end after this. */
const WATCH_WITHIN_MS = 15_000
/** Connections at once, watching or still opening: offers past it are refused. */
const MAX_CONNECTIONS = 3 * MAX_DIRECT_VIEWERS
const connections = new Set<RTCPeerConnection>()
/** Lets the last message reach the viewer before its connection goes. */
const CLOSE_GRACE_MS = 1000

interface DirectViewer {
  pc: RTCPeerConnection
  channel: RTCDataChannel
  /** The shared screen's channel it watches, once it said. */
  watching: string | null
  /** The blobs it holds: never sent twice. */
  has: Set<string>
  /** Its one channel for the share's video (directVideo), while open. */
  video: RTCDataChannel | null
}

const viewers = new Set<DirectViewer>()
let pinging = false

/** Keeps each direct viewer sure the PC is there (from the first one on). */
function ensurePinging() {
  if (pinging) return
  pinging = true
  setInterval(() => {
    for (const viewer of viewers) send(viewer, { type: 'ping' })
  }, PING_MS)
}

function send(viewer: DirectViewer, message: DirectMessage) {
  if (viewer.channel.readyState !== 'open') return
  sendFramed((text) => viewer.channel.send(text), message)
}

/** The viewer is gone, and with it its video, at once. */
function drop(viewer: DirectViewer) {
  viewers.delete(viewer)
  if (viewer.video) closeDirectVideo(viewer.video)
}

function close(viewer: DirectViewer) {
  // The video stops at once; the last message gets its grace.
  drop(viewer)
  setTimeout(() => {
    viewer.channel.close()
    void viewer.pc.close()
  }, CLOSE_GRACE_MS)
}

/**
 * The frame to a direct viewer: the blobs it lacks and can't draw without,
 * then the snapshot, then those to preload, so the slide comes first.
 */
function sendFrame(viewer: DirectViewer, frame: SharedScreenFrame) {
  const sendBlobs = (needed: boolean) => {
    for (const [hash, text] of frame.blobs) {
      if (frame.required.has(hash) !== needed || viewer.has.has(hash)) continue
      send(viewer, { type: 'blob', hash, text })
      viewer.has.add(hash)
    }
  }
  sendBlobs(true)
  const { inline: _, ...snapshot } = frame.snapshot
  send(viewer, { type: 'snapshot', snapshot })
  sendBlobs(false)
}

const watchingCount = () =>
  [...viewers].filter((viewer) => viewer.watching !== null).length

function receive(viewer: DirectViewer, message: unknown) {
  const watch = message as WatchRequest
  if (watch?.type !== 'watch' || typeof watch.channel !== 'string') return
  const frame = latestFrame(watch.channel)
  if (!frame) {
    send(viewer, { type: 'end', reason: 'revoked' })
    return close(viewer)
  }
  if (viewer.watching === null && watchingCount() >= MAX_DIRECT_VIEWERS) {
    send(viewer, { type: 'busy' })
    return close(viewer)
  }
  viewer.watching = watch.channel
  viewer.has = new Set(Array.isArray(watch.have) ? watch.have : [])
  logger.info('Direct viewer watching', { viewers: watchingCount() })
  sendFrame(viewer, frame)
}

/**
 * A video channel, only for a viewer on the same connection that watches,
 * one at a time: a second one is refused, so a viewer takes one slot.
 */
function attachVideo(pc: RTCPeerConnection, channel: RTCDataChannel) {
  const viewer = [...viewers].find(
    (candidate) => candidate.pc === pc && candidate.watching !== null,
  )
  if (!viewer || viewer.video) {
    // Not inside onDataChannel: werift acknowledges the opening after it,
    // and a reset sent first leaves the viewer an ack for a closed channel.
    setTimeout(() => channel.close(), CLOSE_GRACE_MS)
    return
  }
  viewer.video = channel
  attachDirectVideo(channel, () => {
    if (viewer.video === channel) viewer.video = null
  })
}

/**
 * Answers a viewer's WebRTC offer (from this PC's share room), connecting
 * through `iceServers` (the relay's; STUN only for werift: toWeriftConfig):
 * its data channel then carries the shared screen it asks for, and a second
 * one the share's video while the screens show it (directVideo). Returns
 * the answer.
 */
export async function answerViewerOffer(
  offerSdp: string,
  iceServers: IceServer[] = ICE_SERVERS,
): Promise<string> {
  // A link holder can make offers; it gets no more of the PC than this.
  if (connections.size >= MAX_CONNECTIONS) {
    throw new Error('Too many viewer connections opening at once')
  }
  ensurePinging()
  const pc = new RTCPeerConnection({
    ...toWeriftConfig(iceServers),
    bundlePolicy: 'max-bundle',
  })
  pc.onDataChannel.subscribe((channel) => {
    if (channel.label === VIDEO_CHANNEL) return attachVideo(pc, channel)
    const viewer: DirectViewer = {
      pc,
      channel,
      watching: null,
      has: new Set(),
      video: null,
    }
    viewers.add(viewer)
    const unframe = createUnframer((message) => receive(viewer, message))
    channel.onMessage.subscribe((data) => {
      const text =
        typeof data === 'string' ? data : Buffer.from(data).toString('utf-8')
      try {
        unframe(text)
      } catch (error) {
        // Our viewers never send one: whoever did is cut off.
        logger.warn('Unreadable viewer message', { error: String(error) })
        channel.close()
      }
    })
    channel.stateChange.subscribe((state) => {
      if (state === 'closed') drop(viewer)
    })
  })
  connections.add(pc)
  const forget = () => {
    connections.delete(pc)
    for (const viewer of [...viewers]) if (viewer.pc === pc) drop(viewer)
  }
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'failed' || state === 'closed') forget()
  })
  closeWhenGone(pc)
  setTimeout(() => {
    const watching = [...viewers].some(
      (viewer) => viewer.pc === pc && viewer.watching !== null,
    )
    if (watching) return
    forget()
    void pc.close()
  }, WATCH_WITHIN_MS)

  await pc.setRemoteDescription({
    type: 'offer',
    sdp: withoutLanCandidates(offerSdp),
  })
  await pc.setLocalDescription(await pc.createAnswer())
  if (pc.iceGatheringState !== 'complete') {
    await pc.iceGatheringStateChange.watch(
      (state) => state === 'complete',
      GATHER_MS,
    )
  }
  const answer = pc.localDescription
  if (!answer) throw new Error('No local description for the viewer')
  return answer.sdp
}

/** Sends a shared screen's new frame to the viewers watching it directly. */
export function sendToDirectViewers(channel: string, frame: SharedScreenFrame) {
  for (const viewer of viewers) {
    if (viewer.watching === channel) sendFrame(viewer, frame)
  }
}

/** Tells a shared screen's direct viewers it ended, and lets them go. */
export function endDirectViewers(
  channel: string | null,
  reason: 'revoked' | 'expired',
) {
  for (const viewer of viewers) {
    if (channel !== null && viewer.watching !== channel) continue
    send(viewer, { type: 'end', reason })
    close(viewer)
  }
}

export const directViewerCount = (channel: string) =>
  [...viewers].filter((viewer) => viewer.watching === channel).length
