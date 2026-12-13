/** The client's view of /api/mixing (server: service/mixing/types.ts and its README). */

export type ConsoleKind = 'x32' | 'xair' | 'practice'

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  /** Chosen but not answering: writes are refused until it answers again. */
  | 'reconnecting'

export interface ConsoleAddress {
  kind: ConsoleKind
  host: string
  port: number
}

export interface MixingConsole extends ConsoleAddress {
  model?: string
  name?: string
  firmware?: string
}

export interface MixingStatus {
  state: ConnectionState
  console: MixingConsole | null
  error: 'no_answer' | 'connect_failed' | null
}

export type StripKind = 'channel' | 'bus' | 'main'

/** A strip as the console has it: `on` false is muted, `level` is the fader in dB (-90 is -∞). */
export interface MixStrip {
  id: string
  kind: StripKind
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

export type MixTarget =
  | { kind: 'channel'; number: number }
  | { kind: 'bus'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number }

export type MixValue =
  | { target: MixTarget; param: 'on'; value: boolean }
  | { target: MixTarget; param: 'level'; value: number }

/** A console that answered discovery. */
export interface DiscoveredConsole {
  kind: Exclude<ConsoleKind, 'practice'>
  host: string
  port: number
  model?: string
  name?: string
  firmware?: string
}

export type MixingTab = 'service' | 'mixer' | 'mixes' | 'setup'
