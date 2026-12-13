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

/** Who made a logged change: someone in Church Hub, the default mix and its overrides, an undo, the assistant, or the mixer itself. */
export type ChangeSource = 'operator' | 'automation' | 'undo' | 'ai' | 'console'

export type SkipReason =
  | 'locked'
  | 'protected'
  | 'step_too_large'
  | 'rate_limited'

/** One logged change (server: service/mixing/changes/types.ts). */
export interface MixChange {
  id: number
  groupId: string
  source: ChangeSource
  /** What it was for: a song's or a scene's name. */
  reason: string | null
  change: MixValue
  /** Null when the console's value wasn't known: it can't be undone. */
  before: boolean | number | null
  after: boolean | number | null
  status: 'applied' | 'skipped'
  skipReason: SkipReason | null
  undoOf: number | null
  /** The undo that undid this change, if one did. */
  undoneBy: number | null
  user: { id: number; name: string | null } | null
  at: number
}

export interface ChangePage {
  changes: MixChange[]
  /** Pass as `before` for the older page; null on the last one. */
  nextBefore: number | null
}

/** A parameter the operator moved: automation leaves it alone until resumed. */
export interface MixLock {
  key: string
  target: MixTarget
  param: MixValue['param']
  since: number
}

export interface UndoRefusal {
  changeId: number
  reason: 'changed_since' | 'already_undone' | 'not_undoable'
  current?: boolean | number
}

export interface UndoResult {
  undone: MixChange[]
  refused: UndoRefusal[]
}
