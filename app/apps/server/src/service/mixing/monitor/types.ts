import type { RestoreValue, RoutingChange } from '../hostfx/types'
import type { PlanText } from '../planText/planText'
import type { RoutingKind } from '../routing/types'
import type { UsbSendCandidate } from '../routing/usbSendCandidate'

/**
 * Monitoring: a mix (Main L/R or a bus) on the console's USB sends, so this
 * computer hears it and streams it to phones and computers (monitor audio).
 * Routing values are the console's own, keyed by OSC address, as Host FX.
 */

/** The mix to listen to: Main L/R (stereo, two USB channels) or a bus (mono, one; stereo on a WING). */
export type MixRef = { kind: 'main' } | { kind: 'bus'; number: number }

/** What one of the mix's USB channels carries: an X Air USB send source, or an X32 output source. */
export interface MixSource {
  source: number
  /** WING: the group the source is a number of (BUS, MAIN). */
  group?: string
  /** "Main L", "Bus 3" */
  label: PlanText
}

export interface MonitorPlan {
  mix: MixRef
  /** "main", "bus-3" */
  mixKey: string
  mixerKind: RoutingKind
  /** "Bus 3 'Iosif IEM'", "Main L/R" */
  label: string
  /** USB sends (console → computer, 1-based) carrying the mix: Main L then R, or the bus. */
  usbChannels: number[]
  /** What changes, in order; empty when the mix is already on USB. */
  changes: RoutingChange[]
  /** Every routing value the monitor depends on, changed or already right: what status checks. */
  requires: Record<string, string | number>
  notes: PlanText[]
  warnings: PlanText[]
  /** A Host FX slot, another monitor or the solo loop needs these set differently: applying would break it. */
  conflicts: PlanText[]
  /** X Air: no USB send is free, nothing changes: ask which to take, then plan again with usbSend. */
  needsChoice?: UsbSendCandidate[]
  /** True when a saved monitor routing holds the mix already. */
  held: boolean
}

/** A monitor routing as stored in the mixing DB (`mixing_monitor_routings`), per saved console. */
export interface MonitorRouting {
  consoleId: string
  mixKey: string
  mix: MixRef
  mixerKind: RoutingKind
  label: string
  usbChannels: number[]
  requires: Record<string, string | number>
  /** What the routing overwrote, in the order it changed it; release writes it back, last first. */
  restore: RestoreValue[]
  /** The change-log group of the last apply (undoGroup undoes it). */
  groupId: string | null
  createdAt: number
  updatedAt: number
}

/** A mix the console has, named as on the console. */
export interface MixOption {
  mix: MixRef
  mixKey: string
  label: string
  /** 2 for Main L/R and a WING's buses, 1 for a bus. */
  channels: 1 | 2
}

/** A mix as monitor audio can offer it: where it is on USB now, and whether a monitor routing holds it. */
export interface MonitorMix extends MixOption {
  /** The USB sends carrying it now, Main L then R; [] when it isn't on USB. */
  usbChannels: number[]
  held: boolean
}

/** What the console solos, heard through its solo loop (Phones cabled into two inputs) on those inputs' USB sends. */
export interface SoloMix {
  mixKey: 'solo'
  /** "Solo (Ch 13-14)" */
  label: string
  /** The USB sends carrying the loop, L then R. */
  usbChannels: number[]
  loopChannels: number[]
  /** Why it can't be heard (a loop channel on no USB send); absent when it can. */
  problem?: PlanText
}

export interface MonitorRoutingStatus {
  mixKey: string
  mix: MixRef
  label: string
  usbChannels: number[]
  since: number
  /** `lost`: the console no longer has every value (a scene load, a reboot): apply again. `unknown`: not connected. */
  state: 'ok' | 'lost' | 'unknown'
  differs: {
    address: string
    wanted: string | number
    now: string | number | null
  }[]
  groupId: string | null
}

export interface MonitorStatus {
  consoleId: string
  routings: MonitorRoutingStatus[]
  /** Main L/R and every bus with its name, and where each is on USB now; only while connected. */
  mixes?: MonitorMix[]
  /** The solo loop as a mix; only with a loop, while connected. */
  solo?: SoloMix
}
