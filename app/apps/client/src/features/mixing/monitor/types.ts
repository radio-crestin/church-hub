import type { PlanText } from '../types'

/** The mix to listen to: Main L/R or a bus. */
export type MonitorMixRef = { kind: 'main' } | { kind: 'bus'; number: number }

/** A mix Monitor audio can offer, and where it is on USB now. */
export interface MonitorMix {
  mix: MonitorMixRef
  /** "main", "bus-2" */
  mixKey: string
  /** "Main L/R", "Bus 2 'Iosif IEM'" */
  label: string
  channels: 1 | 2
  /** The USB sends carrying it now; [] when it isn't on USB. */
  usbChannels: number[]
  /** Church Hub put it on USB (release puts the console back). */
  held: boolean
}

/** The virtual mixer that plays, and the parts of it that can be heard alone. */
export interface MonitorVirtual {
  id: string
  name: string | null
  running: boolean
  parts: { mixKey: string; kind: 'group' | 'fx' | 'channel'; name: string }[]
}

/** The solo loop as a mix: whatever the console solos. */
export interface MonitorSoloMix {
  mixKey: 'solo'
  label: string
  usbChannels: number[]
  loopChannels: number[]
  /** Why the solo can't be heard now, said by the app (planText). */
  problem?: PlanText
}

export interface MonitorStatus {
  /** null: no console is chosen. */
  consoleId: string | null
  routings: {
    mixKey: string
    label: string
    usbChannels: number[]
    state: 'ok' | 'lost' | 'unknown'
  }[]
  /** null: this computer has no virtual mixer. */
  virtual: MonitorVirtual | null
  /** Only while the console is connected. */
  mixes?: MonitorMix[]
  solo?: MonitorSoloMix
  streams: { mixKey: string; listeners: number }[]
}

/** A routing change the plan would make, in words where the console uses codes. */
export interface MonitorPlanChange {
  address: string
  value: string | number
  from: string | number | null
  purpose: PlanText
  fromText?: PlanText
  valueText?: PlanText
}

export interface MonitorPlan {
  mixKey: string
  label: string
  usbChannels: number[]
  changes: MonitorPlanChange[]
  notes: PlanText[]
  warnings: PlanText[]
  conflicts: PlanText[]
  needsChoice?: { usb: number; carries: string }[]
}

/** What the player reports twice a second. */
export interface MonitorStats {
  /** From the packet arriving to the headphones: the jitter buffer plus the device's output latency, in ms. */
  delayMs: number
  /** Times it ran dry (each one a short gap). */
  dropouts: number
  /** Peak per channel since the last report, dBFS. */
  peakDb: number[]
  /** A sample reached full scale since the last report. */
  clipped: boolean
}

/**
 * What this device plays. `code`: why it stopped or is reconnecting, the
 * server's code on the stream socket or the player's own (`noServer`,
 * `refused`, `stopped`, `cantPlay`), its text under `monitor.player.<code>`.
 */
export type MonitorPlayerState =
  | { kind: 'idle' }
  | { kind: 'connecting'; mixKey: string }
  | { kind: 'playing'; mixKey: string; label: string; channels: number }
  /** The stream dropped and comes back by itself. */
  | { kind: 'reconnecting'; mixKey: string; code?: string }
  | { kind: 'error'; mixKey: string; code: string }
