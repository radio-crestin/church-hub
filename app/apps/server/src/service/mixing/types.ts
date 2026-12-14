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

/**
 * What a mix value sets, the same on every console. `send`: a channel's send
 * into a bus. `console`: a setting of the whole console (a DCA, a mute group,
 * an effect, routing), its `param` the full path.
 */
export type MixTarget =
  | { kind: 'channel'; number: number }
  | { kind: 'bus'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number }
  | { kind: 'console' }

/**
 * Any other setting of the console's parameter table, as a path under its
 * strip (`mix/pan`, `eq/1/g`, `dyn/thr`, `preamp/hpf`) or, for the
 * `console` target, from the root (`dca/1/fader`, `fx/1/par/01`). It always
 * has a slash, so it never reads as `on` or `level`.
 */
export type MixSettingPath = `${string}/${string}`

/** A setting's value as the console's parameter table has it: dB, Hz, ms, % or a choice (`ON`, `LCut`). */
export type MixSettingValue = number | string

/** Any mix value's value: a mute switch's, a level's or a setting's. */
export type MixParamValue = boolean | MixSettingValue

/**
 * One value of a mix: a strip's or a send's mute switch (`on`), its level in
 * dB (`level`), or any other setting of the console (MixSettingPath).
 */
export type MixValue =
  | { target: MixTarget; param: 'on'; value: boolean }
  | { target: MixTarget; param: 'level'; value: number }
  | { target: MixTarget; param: MixSettingPath; value: MixSettingValue }

/** A value written by applyMix, with what the console had before: what an undo writes back. */
export interface AppliedMixValue {
  change: MixValue
  before: MixParamValue
  after: MixParamValue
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
