/**
 * What one X Air USB send carries, from its source (`/routing/usb/NN/src`)
 * and tap (`/pos`) read through the input patch:
 * - socket: `src` 0-15 at AIN, analog In `input`; `channels` take it.
 * - aux-socket: `src` 16-17 at AIN, the aux in L/R.
 * - channel: `src` 0-15 at a channel tap; `usbReturn` the USB return it plays instead.
 * - aux-return: `src` 16-17 at a channel tap.
 * - mix: FX returns, buses, FX sends, Main L/R.
 */
export type SendCarries =
  | {
      kind: 'socket'
      src: number
      input: number
      channels: number[]
      patchKnown: boolean
    }
  | { kind: 'aux-socket'; src: number; side: 'L' | 'R'; channels: number[] }
  | {
      kind: 'channel'
      src: number
      channel: number
      tap: string
      input?: number
      usbReturn?: number
    }
  | { kind: 'aux-return'; src: number; side: 'L' | 'R'; tap: string }
  | { kind: 'mix'; src: number; label: string }
  | { kind: 'unknown' }

/** Channel → its name ('' when unnamed). */
export type ChannelNames = Record<number, string | undefined>
