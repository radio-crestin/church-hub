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

/** `send`: a channel's send into a bus (X Air 7-10: an effect). `console`: a setting of the whole console. */
export type MixTarget =
  | { kind: 'channel'; number: number }
  | { kind: 'bus'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number }
  | { kind: 'console' }

/** Any other setting: its path under the strip (`eq/1/g`), or from the root for the console (`dca/1/fader`). */
export type MixSettingPath = `${string}/${string}`

export type MixSettingValue = number | string

export type MixParamValue = boolean | MixSettingValue

export type MixValue =
  | { target: MixTarget; param: 'on'; value: boolean }
  | { target: MixTarget; param: 'level'; value: number }
  | { target: MixTarget; param: MixSettingPath; value: MixSettingValue }

export type MixParam = Pick<MixValue, 'target' | 'param'>

/** How the console's parameter table describes a setting. */
export type SettingType =
  | { kind: 'string' }
  | { kind: 'enum'; values: string[] }
  | { kind: 'int'; min: number; max: number }
  | { kind: 'linf'; min: number; max: number; step: number }
  | { kind: 'logf'; min: number; max: number; steps: number }
  | { kind: 'level'; minDb: number; maxDb: number }
  | { kind: 'bitmap'; bits: number }

/** A setting of the console as it has it now (GET /api/mixing/settings). */
export interface ConsoleSetting {
  target: MixTarget
  param: MixValue['param']
  address: string
  description: string
  type: SettingType
  unit?: string
  value: MixParamValue
  /** Who may set it: `mix` (mixing.control), `setup` (mixing.setup), `confirm` (mixing.setup and a confirmation each time; never kept in a mix). */
  access: SettingAccess
}

export type SettingAccess = 'mix' | 'setup' | 'confirm'

/** A console that answered discovery. */
export interface DiscoveredConsole {
  kind: Exclude<ConsoleKind, 'practice'>
  host: string
  port: number
  model?: string
  name?: string
  firmware?: string
}

export type MixingTab = 'service' | 'mixer' | 'setup'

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
  before: MixParamValue | null
  after: MixParamValue | null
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
  current?: MixParamValue
}

export interface UndoResult {
  undone: MixChange[]
  refused: UndoRefusal[]
}

/** Where a mix layer applies: always, while an OBS scene is on air, or while a song is shown. */
export type MixLayerScope = 'default' | 'scene' | 'song'

/** The default mix or an override: only the parameters it sets (server: service/mixing/follow/types.ts). */
export interface MixLayer {
  scope: MixLayerScope
  /** '' for the default; the OBS scene's name, or the song's id. */
  key: string
  values: MixValue[]
  /** It changes what the room hears too: a channel's or the main mix's mute or fader. */
  affectsRoom: boolean
  /** Its scene or song was deleted: it applies to nothing until one comes back or it is removed. */
  orphaned?: boolean
  updatedAt: number
}

export type LayerRef = Pick<MixLayer, 'scope' | 'key'>

export interface FollowStatus {
  following: boolean
  state: 'following' | 'paused' | 'disconnected'
  moment: {
    obsScene: string | null
    songId: number | null
  }
  /** The layers that apply now, the lowest first: the last one wins. */
  activeLayers: LayerRef[]
}

/** What automation and the assistant never turn down (server: GET /api/mixing/safety). */
export interface MixingSafety {
  /** The preacher's channel number, or null when not chosen. */
  preacherChannel: number | null
}
