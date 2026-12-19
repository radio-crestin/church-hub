import type { PlanText } from '../planText/planText'
import type { ChannelLink } from '../routing/channelLink'
import type { RoutingKind } from '../routing/types'
import type { UsbSendCandidate } from '../routing/usbSendCandidate'
import type { MixParamValue } from '../types'

/**
 * Host FX: effects that run on this computer, fed by the console's USB sends
 * and played back through its USB returns. Routing values are the console's
 * own (`'ON'`, `'AN1-8'`, `8`), as it reports them, keyed by OSC address.
 */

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

/** One routing value to write, with what it was and why. */
export interface RoutingChange {
  address: string
  value: string | number
  from: string | number | null
  purpose: PlanText
  /** `from` and `value` in words where they are codes ("Bus 5", "Post-fader"). */
  fromText?: PlanText
  valueText?: PlanText
}

/** What another holder of console values (a saved slot, a monitor) needs, so a new plan doesn't break it. */
export interface SlotClaim {
  slotId: string
  name: string
  /** Who holds it, in words: `Host FX slot "Vocal Plate"` (the default), `monitor Bus 3`. */
  holder?: PlanText
  requires: Record<string, string | number>
  engine: EngineMapping
}

export interface PlanContext {
  /** The console's other saved slots, and what other holders (monitors) claim. */
  otherSlots?: SlotClaim[]
  /** Channels something else depends on. */
  links?: ChannelLink[]
  /** Input meter levels now (dBFS) by channel, for the USB send picker. */
  levels?: Record<number, number>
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
  notes: PlanText[]
  warnings: PlanText[]
  /** Another slot needs these set differently: applying would break it. */
  conflicts: PlanText[]
  /** Return or insert channels in use: applying needs the person's confirmation. */
  occupied: PlanText[]
  /** X Air: no USB send is free; ask which, then plan again with usbSend. */
  needsChoice?: UsbSendCandidate[]
  /** X Air, a send to an FX return: no aligned USB pair is free; plan again with usbReturn. */
  needsReturnChoice?: { usb: number; carries: PlanText }[]
}

/** The temporary loop that times a slot's round trip. */
export interface PingPlan {
  changes: RoutingChange[]
  /** The engine sends its ping on USB out `engineWrites` and hears it on USB in `engineReads`. */
  ping: { engineWrites: number; engineReads: number }
  notes: PlanText[]
}

/** One effect of a slot's chain, as stored and as the engine takes it. */
export interface ChainEffect {
  /** Unique in its chain ("plate", "plate-2", "valhallaroom"). */
  id: string
  /** A built-in effect's id (`plate`), or an installed plug-in's (`vst3:…`, `clap:…`). */
  effect: string
  bypass: boolean
  /** A built-in effect's parameters, by id, in their units. */
  params: Record<string, number>
  /** An installed plug-in's own state (`{ data: base64 }`), kept as it changes; null until it reports one. */
  state: unknown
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
  notes: PlanText[]
  /** The change-log group of the last apply (undoGroup undoes it). */
  groupId: string | null
  /** A latency ping's change-log group while its loop is on the console (a ping cut short leaves it). */
  pingGroupId: string | null
  /** The effects, in signal order (at most 8): sent to the engine whenever it isn't empty. */
  chain: ChainEffect[]
  createdAt: number
  updatedAt: number
}

/** A value a slot needs that the console has differently now. */
export interface RoutingDiffer {
  address: string
  wanted: string | number
  /** null when the console didn't answer. */
  now: string | number | null
}

export interface SlotStatus {
  slotId: string
  name: string
  label: string
  kind: HostFxKind
  /** Where the effect comes back, and on which USB channels: "FX return 2, USB 13-14". */
  returnsOn: PlanText
  request: HostFxRequest
  engine: EngineMapping
  chain: ChainEffect[]
  /** The change-log group of the last apply. */
  groupId: string | null
  updatedAt: number
  /**
   * `ok`: the console has every value the slot needs; `lost`: some differ
   * (a scene load or a reboot): plan and apply it again; `unknown`: the
   * console isn't connected.
   */
  state: 'ok' | 'lost' | 'unknown'
  differs: RoutingDiffer[]
  /** `differs` in words: "Ch 10 plays USB 12, the slot writes USB 10". */
  problems: PlanText[]
  /** A latency ping's loop is still on the console (host_fx_ping_routing restore puts it back). */
  pingLeft: boolean
}

export interface HostFxStatus {
  consoleId: string
  slots: SlotStatus[]
  /** USB channels the slots use: inputs console → computer, outputs computer → console, passthrough copied through. */
  usb: {
    inputs: { usb: number; slotId: string }[]
    outputs: { usb: number; slotId: string }[]
    passthrough: { usb: number; slotId: string }[]
  }
}
