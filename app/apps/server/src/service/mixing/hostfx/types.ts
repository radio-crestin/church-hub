import type { MixParamValue } from '../types'

/**
 * Host FX: effects that run on this computer, fed by the console's USB sends
 * and played back through its USB returns. Routing values are the console's
 * own (`'ON'`, `'AN1-8'`, `8`), as it reports them, keyed by OSC address.
 */

/** X32/M32 (and the practice mixer) or X Air: the two routing models. */
export type RoutingKind = 'x32' | 'xair'

export type HostFxKind = 'send' | 'insert'

/** X Air FX return N (1-4): it plays a USB pair instead of FX N's output. */
export interface FxReturnTarget {
  kind: 'fxreturn'
  number: number
}

export interface HostFxRequest {
  kind: HostFxKind
  /** Send: the mix bus that feeds the effect. */
  bus?: number
  /** Send, X Air only: the FX send (1-4) that feeds the effect, instead of a bus. */
  fxSend?: number
  /** Insert: the channel the effect goes into. */
  channel?: number
  /** Send: the channel the effect comes back on, "aux" (X Air aux return), or an X Air FX return. */
  returnTo?: number | 'aux' | FxReturnTarget
  /** Send: come back in stereo, on returnTo and the next channel. */
  stereo?: boolean
  /** The USB send (console → computer) the engine reads; chosen when omitted. */
  usbSend?: number
  /** Send to an FX return: the odd USB channel of the pair it plays (13 = USB 13-14); chosen when omitted. */
  usbReturn?: number
  /** The slot's name; an unnamed return channel is named after it on the console. */
  name: string
  /** Send: rename a return channel the user named. Default: keep their name. */
  rename?: boolean
}

/** USB channel numbers (1-based) the audio engine uses for a slot. */
export interface EngineMapping {
  /** USB inputs (console → computer) the effect reads. */
  inputs: number[]
  /** USB outputs (computer → console) the effect writes. */
  outputs: number[]
  /** Channels copied from USB in to USB out unchanged (X32 blocks of 8). */
  passthrough: number[]
}

/** A console's routing as read: address → value; addresses that didn't answer are missing. */
export interface RoutingSnapshot {
  kind: RoutingKind
  values: Record<string, string | number>
}

/** One routing value to write, with what it was and why. */
export interface RoutingChange {
  address: string
  value: string | number
  from: string | number | null
  purpose: string
  /** `from` and `value` in words where they are codes ("Bus 5", "Post-fader"). */
  fromText?: string
  valueText?: string
}

/** What another saved slot needs from the console, so a new plan doesn't break it. */
export interface SlotClaim {
  slotId: string
  name: string
  requires: Record<string, string | number>
  engine: EngineMapping
}

/** A channel something else depends on (the preacher's channel). */
export interface ChannelLink {
  channel: number
  why: string
}

export interface PlanContext {
  /** The console's other saved slots. */
  otherSlots?: SlotClaim[]
  /** Channels something else depends on. */
  links?: ChannelLink[]
  /** Input meter levels now (dBFS) by channel, for the USB send picker. */
  levels?: Record<number, number>
}

/** 1 already carries it, 2 free and silent, 3 free with a signal (or level unknown), 4 in use: only when named. */
export type PickRank = 1 | 2 | 3 | 4

export interface UsbSendCandidate {
  usb: number
  /** "In 14 → Ch 11 'Vox'", "Main L" */
  carries: string
  rank: PickRank
  why: string[]
  /** The named or linked channels whose USB track a recording loses on it. */
  loses: string[]
}

export interface HostFxPlan {
  slotId: string
  kind: HostFxKind
  mixerKind: RoutingKind
  name: string
  /** The name the return channel gets on the console (12 characters at most). */
  label: string
  /** What changes, in order; values already right are left out. */
  changes: RoutingChange[]
  /** Every routing value the slot depends on, changed or already right: what status checks. */
  requires: Record<string, string | number>
  engine: EngineMapping
  notes: string[]
  warnings: string[]
  /** Another slot needs these set differently: applying would break it. */
  conflicts: string[]
  /** Return or insert channels in use: applying needs the person's confirmation. */
  occupied: string[]
  /** X Air: no USB send is free; ask which, then plan again with usbSend. */
  needsChoice?: UsbSendCandidate[]
  /** X Air, a send to an FX return: no aligned USB pair is free; plan again with usbReturn. */
  needsReturnChoice?: { usb: number; carries: string }[]
}

/** The temporary loop that times a slot's round trip. */
export interface PingPlan {
  changes: RoutingChange[]
  /** The engine sends its ping on USB out `engineWrites` and hears it on USB in `engineReads`. */
  ping: { engineWrites: number; engineReads: number }
  notes: string[]
}

/** A value to write back when the slot goes: what the console had before the slot changed it. */
export interface RestoreValue {
  address: string
  value: MixParamValue
}

/** A host FX slot as stored in the mixing DB (`mixing_hostfx_slots`), per saved console. */
export interface HostFxSlot {
  consoleId: string
  slotId: string
  name: string
  /** The return channel's name on the console. */
  label: string
  kind: HostFxKind
  mixerKind: RoutingKind
  request: HostFxRequest
  requires: Record<string, string | number>
  engine: EngineMapping
  /** What the slot overwrote, written back by remove. */
  restore: RestoreValue[]
  notes: string[]
  /** The change-log group of the last apply (undoGroup undoes it). */
  groupId: string | null
  /** A latency ping's change-log group while its loop is on the console (a ping cut short leaves it). */
  pingGroupId: string | null
  /** The effects, in order: filled by the engine's step (empty for now). */
  chain: unknown[]
  createdAt: number
  updatedAt: number
}
