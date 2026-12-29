import type { NamedSetting } from './console/namedSetting'
import type { MixerTraits } from './family/mixerTraits'
import type { MixerKind } from './mixers/types'

/** The consoles Mixing drives: Behringer/Midas X32 or M32, X Air (XR12/16/18, MR18), Behringer WING (full-size, Compact, Rack), or the built-in practice mixer (an offline X32). */
export type ConsoleKind = 'x32' | 'xair' | 'wing' | 'practice'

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
  /** It answers, and every strip is being read: nothing of it is shown as its own yet. Writes are refused meanwhile. */
  | 'reading'
  | 'connected'
  /** Chosen, but not answering: retried every few seconds. Writes are refused meanwhile. */
  | 'reconnecting'

/** Why the console isn't connected: `no_answer` (nothing answered OSC there) or `connect_failed` (the UDP socket failed). */
export type ConnectionError = 'no_answer' | 'connect_failed'

export interface MixingStatus {
  state: ConnectionState
  console: (ConsoleAddress & Partial<ConsoleIdentity>) | null
  /** What the chosen console has, so a page shows only that; null with none chosen. */
  traits: MixerTraits | null
  error: ConnectionError | null
  /** Only when true: it refuses the connection its levels come over (a WING's remote lock), so its meters stay empty and its changes may not show while another app is connected to it. */
  noLevels?: true
}

/**
 * A console's strips, the same on every console: input channels, aux and FX
 * returns, mix buses, FX sends (X Air), matrices (X32), DCA groups and the main mix.
 */
export type StripKind =
  | 'channel'
  | 'auxin'
  | 'fxreturn'
  | 'bus'
  | 'fxsend'
  | 'matrix'
  /** Main 2-4 of a WING; the first is `main`, as on every mixer. */
  | 'extramain'
  | 'dca'
  | 'main'

/** A strip as the console has it. `on` false is muted; `level` is the fader in dB (-90 is -∞). */
export interface MixStrip {
  /** The console's own path: `ch/01`, `bus/01` (X32) or `bus/1` (X Air), `main/st` (X32) or `lr` (X Air), `dca/1`. */
  id: string
  kind: StripKind
  /** 1-based; 0 for the main mix. */
  number: number
  name: string
  color: string
  on: boolean
  level: number
  /** -100 (left) to 100 (right); null on a strip without pan (a DCA). */
  pan: number | null
  /** The DCA groups it belongs to (1-based); empty on a DCA. */
  dcas: number[]
  /** The mute groups it belongs to (1-based); empty on a DCA. */
  muteGroups: number[]
}

export interface MixState {
  channels: MixStrip[]
  /** Aux ins and FX returns. */
  returns: MixStrip[]
  buses: MixStrip[]
  /** X Air's FX sends; none on an X32 (its effects take buses). */
  fxSends: MixStrip[]
  /** An X32's and a WING's matrices; none on an X Air. */
  matrices: MixStrip[]
  /** A WING's Main 2-4; none on the others. */
  extraMains: MixStrip[]
  dcas: MixStrip[]
  main: MixStrip
}

/** A strip a value sets, the same on every console. */
export type StripTarget =
  | { kind: Exclude<StripKind, 'main'>; number: number }
  | { kind: 'main' }

/**
 * A Host FX slot on the virtual mixer (CH-324), on the saved console
 * `console` its slot is routed on: its whole chain (no `effect`), or one
 * effect of it (`effect` its id in the chain, `type` the built-in effect or
 * plug-in it is). `label` is how Changes names it ("Vox Chain · Vocal Plate").
 * Its params: `chain` (the chain as JSON), `bypass`, `param/<id>` (a built-in
 * effect's) and `plugin/<id>` (an installed plug-in's, in its units).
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
 * The broadcast mix on the virtual mixer (CH-299): the whole mix (`mix`), a
 * channel, group or effects bus by its name, or the master; `insert` one
 * effect of its chain, by id. `label` is how Changes names it, by the
 * mixer's name ("Virtual mixer · Preacher", "Stream · Master · ss-eq"). Its params: a strip's
 * (`trimDb`, `invert`, `delayMs`, `faderDb`, `pan`, `group`, `send/<bus>`,
 * `follow`), a chain's `inserts` (JSON), an insert's `param/<id>`, `bypass`
 * and `preset`, and the mix's `config`, `channels`, `enabled`, `manualProfile`,
 * `profiles`, `rules`, `detect`, `output` and `onAir`.
 */
export interface BroadcastTarget {
  kind: 'broadcast'
  /** The virtual mixer it is of; absent: the ready-made one. */
  mixer?: string
  node: 'mix' | 'channel' | 'group' | 'fx' | 'master'
  name?: string
  insert?: string
  label: string
}

/**
 * A mixer itself, not its sound (CH-421): a console or virtual mixer added, renamed, set up or removed. Its params are
 * in mixers/changes/types.ts. `label` is its name when it changed.
 */
export interface MixerTarget {
  kind: 'mixer'
  mixer: MixerKind
  id: string
  label: string
}

/**
 * What a mix value sets. A strip; `send`: a channel's send into a bus (X Air:
 * buses 7-10 are its FX sends); `fx`: an effects rack slot; `headamp`: a
 * preamp by the console's own number (X32 0-127, X Air 1-24); `console`: any
 * other parameter, by its OSC address in `param` (links, mute groups, routing);
 * `hostfx`: a Host FX chain or effect, and `broadcast`: the broadcast mix,
 * both on the virtual mixer.
 */
export type MixTarget =
  | StripTarget
  | { kind: 'send'; channel: number; bus: number }
  | { kind: 'fx'; number: number }
  | { kind: 'headamp'; number: number }
  | { kind: 'console' }
  | HostFxTarget
  | BroadcastTarget
  | MixerTarget

/**
 * A parameter of a target: `on` (unmuted), `level` (fader, dB), `name` and
 * `color`, or the parameter's path under the target as the console names it
 * (`mix/pan`, `preamp/hpf`, `gate/thr`, `dyn/ratio`, `eq/2/g`, `insert/on`,
 * `grp/dca`, `par/01`). A send's: `on`, `level`, `pan`, `tap`, `type`.
 * `console`'s: the OSC address.
 */
export type MixParam = string

/** A switch (on/off), a number (dB, Hz, %, ms, a bitmap) or a choice or text. */
export type MixParamValue = boolean | number | string

/** One value of a mix. */
export interface MixValue {
  target: MixTarget
  param: MixParam
  value: MixParamValue
  /** An automation's numbered setting of a WING: the model it was chosen for, so it is never written onto another's knob. */
  setting?: NamedSetting
}

/** A value written by applyMix, with what the console had before: what an undo writes back. */
export interface AppliedMixValue {
  change: MixValue
  /** Which of the values asked for this is; null for one the console reset as it took the one asked for before it (a new effect's defaults). */
  asked: number | null
  before: MixParamValue
  /** Null: a setting that went with the model loaded before (a WING). */
  after: MixParamValue | null
}

export type MixingEvent =
  | { type: 'status'; status: MixingStatus }
  /** The connected console began or stopped refusing its levels (`noLevels`): the rest of its status is as it was. */
  | { type: 'levels' }
  /** Strips whose name, colour, mute, level, pan or DCAs changed: from the console (another app, the desk) or from applyMix. */
  | { type: 'strips'; strips: MixStrip[] }
  /** Other parameters changed (EQ, dynamics, sends, effects): the targets they belong to, as mixTargetKey names them. */
  | { type: 'params'; targets: string[] }
  /** The change log grew, or a change was undone (service/mixing/changes). */
  | { type: 'changes' }
  /** A console was saved, renamed or forgotten (Settings › Mixing › Devices). */
  | { type: 'consoles' }
  /** A mixer configuration was saved, renamed, deleted or switched to (the mixer picker). */
  | { type: 'mixers' }
  /** A listen started, moved to another strip or ended (service/mixing/listen). */
  | { type: 'listen' }
  /** A snapshot or console backup was taken, renamed, imported or deleted. */
  | { type: 'scenes' }
  /** A locator was added, renamed, moved or removed (the Changes view). */
  | { type: 'locators' }
  /** Agents' data changed: playbooks or their runs, memory rows, sound notes, the analysis environment, the controls an agent highlights (Map mode), agents' saved proposals, the performers, stage, equipment or console setups, the OBS camera sync (a test's progress, its profiles, the last apply), a ring-out (its progress, a new or undone one), or the agent pane's layout. */
  | {
      type:
        | 'playbooks'
        | 'memory'
        | 'notes'
        | 'analysis'
        | 'map'
        | 'proposals'
        | 'performers'
        | 'stage'
        | 'equipment'
        | 'setup'
        | 'obs_sync'
        | 'ringout'
        | 'agent_pane'
    }
  /** Rooms changed: added, edited, removed, or another one chosen for the console (Mixer › Room). */
  | { type: 'rooms' }
  /** The safety settings changed: the preacher's protected channel (Settings › Mixing › AI agents). */
  | { type: 'safety' }
  /** A Host FX slot was applied, removed or pinged (its routing on the console, its record). */
  | { type: 'hostfx' }
  /** The broadcast mix changed: its setup, whether it runs, what is on air, its feeds, events, a render or a playback. */
  | { type: 'broadcast' }
  /** A mix was put on USB for monitoring or released (service/mixing/monitor), or a monitor stream started or ended. */
  | { type: 'monitor' }
  /** Agent pages changed: the pages' ids, so an open page reads only its own again. */
  | { type: 'pages'; targets: string[] }
  /** A terminal started, exited, closed, or a viewer came or went (service/mixing/terminals). */
  | { type: 'terminals' }
  /** A phone test-signal page changed: its step, message, results or the phone's last action. */
  | { type: 'signal' }
  /** Recordings changed: one started, stopped, was renamed, imported or deleted, a note, a playback or a pending routing restore. */
  | { type: 'recordings' }
  /** What plays through the console changed: it started, paused, played on, ended or stopped (every page's side menu shows it). */
  | { type: 'playback' }
  /** More of a recording's waveform was read, or all of it: the recordings' ids. */
  | { type: 'waveform'; targets: string[] }
