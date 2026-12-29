import {
  type OpenShareStream,
  type ShareStreamHandlers,
  type ShareStreamSource,
  supportsShareVideo,
} from '~/features/presentation/screen-share'
import type { DirectVideoControl, DirectVideoHello } from '../types'

/** A piece's first byte: the last of its message (else more follow). */
const LAST = 1
/** No direct connection: asked again this often, for when one comes. */
const NOT_DIRECT_RETRY_MS = 3000
/** As many watch the video as the PC streams to: asked again this late. */
const FULL_RETRY_MS = 30_000
/** The screens stopped showing the share: its last frame stays meanwhile. */
const OFF_RETRY_MS = 3000

/** Why the share's video can't play here; null while it can. */
export type WatchVideoBlock = 'notDirect' | 'full' | null

/** Puts a message's pieces back together. */
function joinPieces(pieces: Uint8Array[]): Uint8Array {
  if (pieces.length === 1) return pieces[0]
  const whole = new Uint8Array(pieces.reduce((n, p) => n + p.byteLength, 0))
  let offset = 0
  for (const piece of pieces) {
    whole.set(piece, offset)
    offset += piece.byteLength
  }
  return whole
}

/** A connection that only closes, after `ms`: the player then asks again. */
function retryAfter(handlers: ShareStreamHandlers, ms: number) {
  const timer = setTimeout(handlers.onClose, ms)
  return { send: () => {}, close: () => clearTimeout(timer) }
}

/**
 * The share's video for a shared screen's viewer: from the church PC over
 * the direct connection's second data channel (the same stream messages
 * the church's browser screens get, JPEG frames included when H.264 can't
 * come). Through the relay there is none: `onBlock` says why it waits.
 */
export function watchVideoSource(
  openChannel: () => RTCDataChannel | null,
  onBlock: (block: WatchVideoBlock) => void,
): ShareStreamSource {
  let retryAt = 0

  const openStream: OpenShareStream = (handlers) => {
    const wait = retryAt - Date.now()
    if (wait > 0) return retryAfter(handlers, wait)
    const channel = openChannel()
    if (!channel) {
      onBlock('notDirect')
      return retryAfter(handlers, NOT_DIRECT_RETRY_MS)
    }
    channel.binaryType = 'arraybuffer'
    let pieces: Uint8Array[] = []
    const refused = (control: DirectVideoControl) => {
      const full = control.type === 'full'
      retryAt = Date.now() + (full ? FULL_RETRY_MS : OFF_RETRY_MS)
      if (full) onBlock('full')
    }
    channel.onopen = () => {
      const hello: DirectVideoHello = {
        type: 'hello',
        h264: supportsShareVideo(),
      }
      channel.send(JSON.stringify(hello))
      handlers.onOpen()
    }
    channel.onmessage = (event: MessageEvent<string | ArrayBuffer>) => {
      if (typeof event.data === 'string') {
        const message = JSON.parse(event.data) as { type: string }
        if (message.type === 'full' || message.type === 'off') {
          return refused(message as DirectVideoControl)
        }
        onBlock(null)
        return handlers.onText(event.data)
      }
      const piece = new Uint8Array(event.data)
      pieces.push(piece.subarray(1))
      if (piece[0] !== LAST) return
      handlers.onBinary(joinPieces(pieces))
      pieces = []
    }
    channel.onclose = handlers.onClose
    return {
      send: (text) => {
        if (channel.readyState === 'open') channel.send(text)
      },
      close: () => {
        channel.onclose = null
        channel.close()
      },
    }
  }

  // The one stream carries the shared screen or the web page, JPEG frames too.
  return { open: () => openStream, mjpegUrl: () => '', jpegInBand: true }
}
