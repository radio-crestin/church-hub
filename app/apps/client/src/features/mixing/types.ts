/** The client's view of /api/mixing (server: service/mixing/types.ts and its README). */

export type ConsoleKind = 'x32' | 'xair' | 'wing' | 'practice'

/** The mixers that speak one protocol: the practice mixer is an X32. */
export type MixerFamily = 'x32' | 'xair' | 'wing'

/** What a mixer has that another may not (server: service/mixing/family/mixerTraits.ts): a page shows only that, and never asks which mixer it is. */
export interface MixerTraits {
  family: MixerFamily
  effects: number
  muteGroups: number
  sends: number
  extraMains: number
  outputs: boolean
  consoleMeters: boolean
  preferences: boolean
  ownScenes: 'slots' | 'show' | null
  hostFx: boolean
  roomMeasurement: boolean
  consoleSetup: boolean
}

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  /** It answers, and every strip is being read: nothing of it is shown as its own yet. Writes are refused meanwhile. */
  | 'reading'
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
  /** What the chosen console has; null with none chosen. */
  traits: MixerTraits | null
  error: 'no_answer' | 'connect_failed' | null
  /** It refuses the connection its levels come over: the meters stay empty. */
  noLevels?: true
}

/** A console's strips, the same on every console (server: service/mixing/types.ts). */
export type StripKind =
  | 'channel'
  | 'auxin'
  | 'fxreturn'
  | 'bus'
  | 'fxsend'
  | 'matrix'
  /** Main 2-4 of a WING; the first is `main`. */
  | 'extramain'
  | 'dca'
  | 'main'

/** A strip as the console has it: `on` false is muted, `level` is the fader in dB (-90 is -∞). */
export interface MixStrip {
  id: string
  kind: StripKind
  number: number
  name: string
  color: string
  on: boolean
  level: number
  /** -100 (left) to 100 (right); null on a DCA. */
  pan: number | null
  /** The DCA groups it belongs to, 1-based. */
  dcas: number[]
  /** The mute groups it belongs to, 1-based; empty on a DCA. */
  muteGroups: number[]
}

export interface MixState {
  channels: MixStrip[]
  /** Aux ins and FX returns. */
  returns: MixStrip[]
  buses: MixStrip[]
  fxSends: MixStrip[]
  matrices: MixStrip[]
  /** A WING's Main 2-4. */
  extraMains: MixStrip[]
  dcas: MixStrip[]
  main: MixStrip
}

export type StripTarget =
  | { kind: Exclude<StripKind, 'main'>; number: number }
  | { kind: 'main' }

/**
 * A Host FX slot's chain, or one effect of it (`effect` its id in the chain,
 * `type` the built-in effect or plug-in), on the virtual mixer, on the saved
 * console `console`; `label` names it ("Vox Chain · Vocal Plate"). Params:
 * `chain`, `bypass`, `param/<id>`, `plugin/<id>`.
 */
export interface HostFxTarget {
  kind: 'hostfx'
  console: string
  slot: string
  effect?: string
  type?: string
  label: string
}

/**
 * The broadcast mix on the virtual mixer (CH-299): the whole mix, a channel, group or effects bus by name, or the
 * master; `insert` one effect of its chain. `label` names it ("Virtual mixer · Kick").
 */
export interface BroadcastTarget {
  kind: 'broadcast'
  /** Which virtual mixer's, by its id; none: the ready-made one's. */
  mixer?: string
  node: 'mix' | 'channel' | 'group' | 'fx' | 'master'
  name?: string
  insert?: string
  label: string
}

/**
 * A mixer itself, not its sound: added or removed (`saved`, the whole of it, '' while it doesn't exist), its name,
 * room, address, solo loop or source console. `label` is its name then.
 */
export interface MixerSettingTarget {
  kind: 'mixer'
  mixer: 'console' | 'virtual'
  id: string
  label: string
}

/** What a value sets: a strip, a channel's send, an effect, a preamp, any other console parameter (`console`, its address in `param`), Host FX or a virtual mixer's sound, or a mixer itself. */
export type MixTarget =
  | StripTarget
  | { kind: 'send'; channel: number; bus: number }
  | { kind: 'fx'; number: number }
  | { kind: 'headamp'; number: number }
  | { kind: 'console' }
  | HostFxTarget
  | BroadcastTarget
  | MixerSettingTarget

export type MixParamValue = boolean | number | string

/** One value: `on`, `level`, `name`, `color`, or a path as the console names it (`eq/2/g`, `gate/thr`). */
export interface MixValue {
  target: MixTarget
  param: string
  value: MixParamValue
  /** An automation's numbered setting of a WING: the model it was chosen for. */
  setting?: NamedSetting
}

/** A parameter's type and range, as the console has it (server: @church-hub/mixer-osc ParameterType). */
export type ParameterType =
  | { kind: 'string' }
  | { kind: 'enum'; values: string[] }
  | { kind: 'int'; min: number; max: number }
  | { kind: 'linf'; min: number; max: number; step: number }
  | { kind: 'logf'; min: number; max: number; steps: number }
  | { kind: 'level'; minDb: number; maxDb: number }
  | { kind: 'bitmap'; bits: number }

/** A parameter of a target with what the console has now (GET /api/mixing/params). */
export interface MixParamInfo {
  target: MixTarget
  param: string
  address: string
  description: string
  type: ParameterType
  /** Empty when it has none (an effect's Size); null when the console doesn't say. */
  unit: string | null
  readonly: boolean
  /** The console's setup, not its sound: no automation sets it. */
  setup?: boolean
  /** Its own starting value, where it has one per use (an effect's settings). */
  defaultValue?: number
  value: MixParamValue | null
}

/** A console this computer knows (Settings › Mixing › Devices). */
export interface SavedConsole extends ConsoleAddress {
  id: string
  name: string
  /** Its Phones out cabled back into one or two inputs, for Listen. */
  soloLoop?: SoloLoop
  /** The one chosen now. */
  active: boolean
}

/** A console that answered discovery. */
export interface DiscoveredConsole {
  kind: Exclude<ConsoleKind, 'practice'>
  host: string
  port: number
  model?: string
  name?: string
  firmware?: string
}

/** The workspace's views (docs/design/mixing.md). */
export type MixingView = 'mixer' | 'agents' | 'recordings' | 'rooms'

/** The panes around Mixer's pages: a channel's own under the faders, and at the right the changes, the agent's conversation, or, on Agents, what waits for an OK and the guides. */
export type MixingPane = 'detail' | 'changes' | 'agent' | 'guides'

/** What opens over the faders now and then (useMixerDialog). */
export type MixerDialog = 'meters' | 'snapshots' | 'configuration'

/** Who made a logged change: someone in Church Hub, the default mix and its overrides, an undo, the assistant, or the mixer itself. */
export type ChangeSource = 'operator' | 'automation' | 'undo' | 'ai' | 'console'

export type SkipReason =
  | 'protected'
  | 'step_too_large'
  | 'rate_limited'
  | 'solo_loop'

/** The console in the room (over OSC), or Church Hub's virtual mixer (its processing for the broadcast). */
export type MixerKind = 'console' | 'virtual'

/** Which mixer (server: service/mixing/mixers/types.ts): a console by its saved id, or the virtual mixer (`virtual`). */
export interface MixerTag {
  kind: MixerKind
  id: string
  /** null for a console since forgotten. */
  name: string | null
}

/** One of a WING model's numbered settings (`dyn/par/02`): the model it is of, what that model calls it, and its unit ("" for none). */
export interface NamedSetting {
  model: string
  name: string
  unit: string
}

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
  setting?: NamedSetting
  status: 'applied' | 'skipped'
  skipReason: SkipReason | null
  undoOf: number | null
  /** The undo that undid this change, if one did. */
  undoneBy: number | null
  /** The effect type change whose new effect reset this setting: shown and undone with it. */
  resetOf: number | null
  /** Undoing it needs `mixing.setup`. */
  needsSetup?: boolean
  user: { id: number; name: string | null } | null
  /** The agent that made it over MCP ("Claude Code"); null otherwise. */
  agent: string | null
  /** The mixer it went to; null when no console was chosen. */
  mixer: MixerTag | null
  at: number
}

/** Which changes of the log: by who made them, an agent by its name in it, or one session of an agent (a terminal's id). */
export type ChangeLogFilter = Partial<
  Record<'agent' | 'session', string> & { source: ChangeSource }
>

export interface ChangePage {
  changes: MixChange[]
  /** Pass as `before` for the older page; null on the last one. */
  nextBefore: number | null
  /** When it was asked for, on this page's count of its own writes (own-writes/). */
  readAt: number
}

export interface UndoRefusal {
  changeId: number
  reason:
    | 'changed_since'
    | 'already_undone'
    | 'not_undoable'
    | 'other_mixer'
    | 'mixer_removed'
    /** It would remove a mixer (`current`: its name): asked first. */
    | 'removes_mixer'
  current?: MixParamValue
}

export interface UndoResult {
  undone: MixChange[]
  refused: UndoRefusal[]
}

/** What automation and the assistant never turn down (server: GET /api/mixing/safety). */
export interface MixingSafety {
  /** The preacher's channel number, or null when not chosen. */
  preacherChannel: number | null
}

/** The strip soloed alone on the phones now (server: service/mixing/listen/types.ts). */
export interface ListenStatus {
  /** As the console names it: "ch/05", "bus/1", "lr". */
  strip: string
  label: string
  mode: 'pfl' | 'afl' | null
  since: number
  by: { userId: number | null; agent: string | null }
  /** The person's own solos, cleared for the listen and put back after it. */
  clearedSolos: string[]
}

/** A console's solo loop: its Phones out cabled back into one or two of its inputs. */
export interface SoloLoop {
  channels: number[]
  offsetDb?: number
  note?: string
}

export interface SoloLoopProblem {
  channel: number
  kind: 'unmuted' | 'main' | 'send' | 'usbReturn' | 'dca'
  severity: 'danger' | 'warning'
  send?: {
    what: string
    to: { kind: 'bus' | 'fxsend'; number: number }
    db: number
  }
  dcas?: number[]
  /** The write that puts it right. */
  fix?: { address: string; value: string | number }
}

/** The chosen console's solo loop, whether it is safe, and where the computer hears it (GET /api/mixing/solo-loop). */
export interface SoloLoopReport {
  loop: SoloLoop | null
  channels: number[]
  problems: SoloLoopProblem[]
  safe: boolean
  usbSends: number[]
}

/** A snapshot (taken, captured, imported) or a console backup (on connect, on demand). */
export type SceneKind = 'snapshot' | 'backup'

/** A whole scene of the console, without its lines. */
export interface MixScene {
  id: number
  kind: SceneKind
  origin: 'manual' | 'capture' | 'connect' | 'import'
  /** The saved console it was read from. */
  consoleId: string | null
  family: MixerFamily
  /** Empty: named by when and how it was made. */
  name: string
  nodeCount: number
  /** Nodes the mixer never answered for when it was read (0: whole). */
  missing: number
  createdAt: number
  updatedAt: number
}

/** One parameter that differs, from `before` to `after`; `count` changes took it there. */
export interface MixDiffEntry extends Pick<MixValue, 'target' | 'param'> {
  address?: string
  before: MixParamValue | null
  after: MixParamValue | null
  count: number
  setting?: NamedSetting
  /** Scene diffs: setup rather than sound, which a restore leaves unless asked. */
  setup?: SceneSetup
}

/** Setup a restore leaves as it is unless asked: routing, +48V, the console's own settings. */
export type SceneSetup = 'routing' | 'phantom' | 'console'

export interface RestoreResult {
  planned: MixDiffEntry[]
  /** Undo it as one; null on a dry run or with nothing to write. */
  groupId: string | null
  applied: number
  skipped: number
  /** The write the mixer didn't take: what came before it is in `groupId`. */
  failed: { address: string; error: string } | null
  /** Only part of it was written (`failed`, or `unread` nodes). */
  partial: boolean
  /** Scene nodes the mixer didn't answer for: left as they are. */
  unread: string[]
  /** Setup that differs and was left as it is. */
  held: { setup: SceneSetup; count: number }[]
}

/** What a write through the change log did. */
export interface TrackedResult {
  groupId: string
  mixer: MixerTag | null
  applied: MixChange[]
  skipped: MixChange[]
  /** The write the mixer didn't take: what came before it is in `groupId`. */
  failed: { change: MixValue; error: string } | null
}

/** A moment in the service marked in the Changes view. */
export interface MixLocator {
  id: number
  name: string
  at: number
  /** What happened there, for people and agents; '' for none. */
  note: string
  /** The recording that ran when it was put: its notes show it too. */
  recordingId: string | null
  recordingAtMs: number | null
}

/** A text in a plan: a message key under the `plan.` keys of the mixing namespace, and its params (said by utils/planText): a Host FX or monitor routing plan's purposes, notes and warnings. */
export interface PlanText {
  key: string
  params?: Record<string, PlanParam>
}

export type PlanParam = string | number | PlanText | PlanText[]
