/** How a console routes USB: an X32 (and the practice mixer) by card blocks of 8, an X Air send by send. */
export type RoutingKind = 'x32' | 'xair'

/** The console's USB routing as read, address → value; what it didn't answer is left out. */
export interface RoutingSnapshot {
  kind: RoutingKind
  readAt: string
  values: Record<string, string | number>
}

/**
 * What one X Air USB send carries, from its source and tap read through the input patch:
 * - socket: `src` 0-15 at AIN, analog In `input`; `channels` take it (none, one or several).
 * - aux-socket: `src` 16-17 at AIN, the aux in L/R.
 * - channel: `src` 0-15 at a channel tap; `input` the socket it takes, `usbReturn` the USB return it plays instead.
 * - aux-return: `src` 16-17 at a channel tap, the aux return strip.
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
      aux?: 'L' | 'R'
      off?: boolean
      usbReturn?: number
    }
  | { kind: 'aux-return'; src: number; side: 'L' | 'R'; tap: string }
  | { kind: 'mix'; src: number; label: string }
  | { kind: 'unknown' }

/** Channel names: channel → name, unnamed ones left out. */
export type ChannelNames = Record<number, string | undefined>

/** One USB output as a row: what goes to the computer on it. */
export interface UsbSendRow {
  /** "USB 3" (X Air) or "Card 17-24" (X32). */
  output: string
  /** "In 14 → Ch 11 'Pastor'", "Bus 3", "AN9-16". */
  source: string
  /** The X Air send's tap: AIN, IN, PREEQ, POSTEQ, PRE or POST (+M: muted with the channel). */
  tap?: string
}

/** One routing write a recording or playback makes: the address, the value it sets, what it was, and why. */
export interface RoutingChange {
  address: string
  value: string | number
  from?: string | number
  purpose: string
}
