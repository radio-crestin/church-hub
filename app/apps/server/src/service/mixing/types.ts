/** The consoles Mixing drives: Behringer/Midas X32 or M32, X Air (XR12/16/18, MR18), or the built-in practice mixer (an offline X32). */
export type ConsoleKind = 'x32' | 'xair' | 'practice'

/** Where a console answers OSC. The practice mixer has no address (`host` "practice", `port` 0). */
export interface ConsoleAddress {
  kind: ConsoleKind
  host: string
  port: number
}

/** What the console says about itself (`/info`). */
export interface ConsoleIdentity {
  model: string
  name: string
  firmware: string
}

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  /** Chosen, but not answering: retried every few seconds. Writes are refused meanwhile. */
  | 'reconnecting'

/** Why the console isn't connected: `no_answer` (nothing answered OSC there) or `connect_failed` (the UDP socket failed). */
export type ConnectionError = 'no_answer' | 'connect_failed'

export interface MixingStatus {
  state: ConnectionState
  console: (ConsoleAddress & Partial<ConsoleIdentity>) | null
  error: ConnectionError | null
}

export type StripKind = 'channel' | 'bus' | 'main'

/** A strip as the console has it. `on` false is muted; `level` is the fader in dB (-90 is -∞). */
export interface MixStrip {
  /** The console's own path: `ch/01`, `bus/01` (X32) or `bus/1` (X Air), `main/st` (X32) or `lr` (X Air). */
  id: string
  kind: StripKind
  /** 1-based; 0 for the main mix. */
  number: number
  name: string
  color: string
  on: boolean
  level: number
}

export interface MixState {
  channels: MixStrip[]
  buses: MixStrip[]
  main: MixStrip
}

/** What a mix value sets, the same on every console. `send`: a channel's send into a bus. */
export type MixTarget =
  | { kind: 'channel'; number: number }
  | { kind: 'bus'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number }

/** One value of a mix: a strip's or a send's mute switch (`on`) or level in dB (`level`). */
export type MixValue =
  | { target: MixTarget; param: 'on'; value: boolean }
  | { target: MixTarget; param: 'level'; value: number }

/** A value written by applyMix, with what the console had before: what an undo writes back. */
export interface AppliedMixValue {
  change: MixValue
  before: boolean | number
  after: boolean | number
}

export type MixingEvent =
  | { type: 'status'; status: MixingStatus }
  /** Strips whose name, colour, mute or level changed: from the console (another app, the desk) or from applyMix. */
  | { type: 'strips'; strips: MixStrip[] }
  /** The change log grew, or a change was undone (service/mixing/changes). */
  | { type: 'changes' }
  /** A parameter was locked by the operator, or resumed. */
  | { type: 'locks' }
  /** The default mix, an override, the following switch or what is on screen (the active layers) changed. */
  | { type: 'mixes' }
