import type { RTCDataChannel } from 'werift'

import type { DirectVideoControl, DirectVideoHello } from './types'
import { log } from '../../utils/fileLogger'
import { onPresentationStateBroadcast } from '../../websocket'
import { getPresentationState } from '../presentation'
import { type StreamSink, shareRelay } from '../screen-share/relay'
import { isScreenShareActive } from '../screen-share/session'
import { findOpenWebPage, streamForScreens } from '../web-pages'

type Relay = Pick<
  typeof shareRelay,
  'closeViewer' | 'openViewer' | 'remoteViewerCount' | 'viewerMessage'
>

const logger = {
  info: (msg: string, data?: unknown) =>
    log('shared-screens', 'info', msg, data),
  warn: (msg: string, data?: unknown) =>
    log('shared-screens', 'warn', msg, data),
}

/** The data channel a direct viewer opens for the share's, or a web page's, video. */
export const VIDEO_CHANNEL = 'share-video'
/**
 * Viewers this PC sends the share's video to at once, each a copy of the
 * stream on its upload (about 6 Mbit/s at 1080p30, less for still
 * content): three keep a church's uplink well clear of the slides and the
 * livestream. The others keep the slide and say why.
 */
export const MAX_VIDEO_VIEWERS = 3
/** Pieces small enough that every browser takes them as one message. */
const PIECE_BYTES = 16 * 1024
/** A piece's first byte: more of this message follows, or it is the last. */
const MORE = 0
const LAST = 1
/** A viewer that opened the channel says what it decodes within this. */
const HELLO_WITHIN_MS = 10_000
/** Lets the refusal reach the viewer before its channel closes. */
const CLOSE_GRACE_MS = 500

interface VideoChannel {
  /** What it streams, and its place among that relay's viewers, once it does. */
  watching: { relay: Relay; sink: StreamSink } | null
  /** Its owner lets it go (a viewer may open another later). */
  onEnd: () => void
}

/** Every video channel open now, streaming or not. */
const channels = new Map<RTCDataChannel, VideoChannel>()

/** What sends the live picture on the screens now: the share, or a web page. */
function relayOnScreens(): Relay | null {
  const { isHidden, temporaryContent } = getPresentationState()
  if (isHidden) return null
  if (temporaryContent?.type === 'web_page') {
    const page = findOpenWebPage(temporaryContent.data.pageId)
    return page && streamForScreens(page)
  }
  const showsShare = temporaryContent?.type === 'screen_share'
  return showsShare && isScreenShareActive() ? shareRelay : null
}

function control(channel: RTCDataChannel, message: DirectVideoControl) {
  if (channel.readyState === 'open') channel.send(JSON.stringify(message))
}

/**
 * Frees the channel's slot among the video viewers and tells its owner,
 * once, however it ends: the server closing it, or the viewer.
 */
function release(channel: RTCDataChannel) {
  const video = channels.get(channel)
  if (!video) return
  channels.delete(channel)
  video.watching?.relay.closeViewer(video.watching.sink)
  video.onEnd()
}

/** Ends a viewer's video at once. */
function end(channel: RTCDataChannel) {
  release(channel)
  channel.close()
}

/** Says why, frees the slot at once, closes once the message is out. */
function refuse(channel: RTCDataChannel, message: DirectVideoControl) {
  control(channel, message)
  release(channel)
  setTimeout(() => channel.close(), CLOSE_GRACE_MS)
}

/** The relay's messages over `channel`, binary ones in pieces. */
function channelSink(channel: RTCDataChannel): StreamSink {
  return {
    send: (message) => {
      if (channel.readyState !== 'open') return false
      if (typeof message === 'string') {
        channel.send(message)
        return true
      }
      for (let start = 0; start < message.byteLength; start += PIECE_BYTES) {
        const end = Math.min(start + PIECE_BYTES, message.byteLength)
        const piece = Buffer.allocUnsafe(1 + end - start)
        piece[0] = end === message.byteLength ? LAST : MORE
        piece.set(message.subarray(start, end), 1)
        channel.send(piece)
      }
      return true
    },
    bufferedAmount: () => channel.bufferedAmount,
    close: () => channel.close(),
  }
}

/** Starts streaming to `channel` once its viewer says what it decodes. */
function start(channel: RTCDataChannel, hello: DirectVideoHello) {
  const video = channels.get(channel)
  if (!video) return
  const relay = relayOnScreens()
  if (!relay) return refuse(channel, { type: 'off' })
  if (relay.remoteViewerCount() >= MAX_VIDEO_VIEWERS) {
    return refuse(channel, { type: 'full' })
  }
  const sink = channelSink(channel)
  video.watching = { relay, sink }
  relay.openViewer(sink, {
    remote: true,
    h264: hello.h264 === true,
    jpegInBand: true,
  })
  logger.info('Direct viewer watching the live picture', {
    viewers: relay.remoteViewerCount(),
  })
  channel.onMessage.subscribe((data) => {
    try {
      relay.viewerMessage(sink, String(data))
    } catch (error) {
      // Our viewers never send one: whoever did is cut off.
      logger.warn('Unreadable video message', { error: String(error) })
      end(channel)
    }
  })
}

/**
 * A direct viewer's channel for the share's video (the same messages the
 * church's browser screens get: H.264, or JPEG frames when H.264 can't
 * come), while the screens show the share. Read-only: the viewer can only
 * say its size and ask for a keyframe. `onEnd` runs once when it ends,
 * whoever ends it.
 */
export function attachDirectVideo(channel: RTCDataChannel, onEnd: () => void) {
  channels.set(channel, { watching: null, onEnd })
  channel.stateChange.subscribe((state) => {
    if (state === 'closed') release(channel)
  })
  const timer = setTimeout(() => end(channel), HELLO_WITHIN_MS)
  channel.onMessage.once((data) => {
    clearTimeout(timer)
    try {
      start(channel, JSON.parse(String(data)) as DirectVideoHello)
    } catch (error) {
      logger.warn('Unreadable video hello', { error: String(error) })
      end(channel)
    }
  })
}

/** Ends a viewer's video at once: its link ended, or the viewer left. */
export const closeDirectVideo = end

// The screens stopped showing it (hidden, or another slide): so do the
// viewers, which keep its last frame.
onPresentationStateBroadcast(() => {
  if (channels.size === 0) return
  const now = relayOnScreens()
  for (const [channel, { watching }] of [...channels]) {
    if (!now || (watching && watching.relay !== now)) {
      refuse(channel, { type: 'off' })
    }
  }
})
