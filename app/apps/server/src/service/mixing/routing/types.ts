import type { MixerFamily } from '../family/mixerFamily'
import type { PlanText } from '../planText/planText'

/** How a console routes USB: an X32 (and the practice mixer) by card blocks of 8, an X Air send by send. */
export type RoutingKind = MixerFamily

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
  purpose: PlanText
}

/** What an X Air multitrack records: the channel strips (tap IN, the default) or the input sockets (tap AIN), when asked. */
export type RecordSource = 'channels' | 'sockets'

/**
 * What changes a console's routing and puts it back: a recording, the playback, a capture listening at a tap point
 * for the mix analysis (for its seconds); Rooms (CH-294) adds its own.
 */
export type RestoreOwnerKind = 'recording' | 'playback' | 'listening'

/** Who a restore point belongs to: a recording by its id, the playback and the listening capture by '' (one at a time). */
export interface RestoreOwner {
  kind: RestoreOwnerKind
  id: string
}

/** An owner running on a console now, with the name a refusal says ("Sunday", the recording played). */
export interface RoutingHolder extends RestoreOwner {
  name: string
  /** A recording's USB sends, claimed once planned, before its first routing write (its row comes later). */
  sends?: number[]
}

/** Routing Church Hub changed on a console and has yet to put back: what each address was before, one per owner. */
export interface RoutingRestore {
  consoleId: string
  /** Why it was changed, in English for agents and the change log: `Recording "Sunday"`, "Channels 1-8 on USB". */
  label: string
  /** Who changed it, said in the person's language: the recording "Sunday", the playback, the capture. */
  holder: PlanText
  /** address → value before Church Hub changed it, in the order it was changed. */
  before: Record<string, string | number>
  owner: RestoreOwnerKind
  /** The owner's id: the recording's, '' for the playback. */
  ownerId: string
  recordingId: string | null
  createdAt: string
  /** Left by an earlier run of Church Hub that stopped before putting it back: the banner offers to restore it. */
  fromEarlierRun: boolean
  /** Its owner runs now and puts it back itself when it ends. */
  running: boolean
}

/** One routing write as the console took it: `verified` when it reads back the value written. */
export interface RoutingWrite {
  address: string
  value: string | number
  verified: boolean
  /** Why it isn't verified: the console's error, or why the write was skipped (`rate_limited`). */
  error?: string
}
