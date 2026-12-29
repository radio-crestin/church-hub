/**
 * Host FX as the page reads it (server: service/mixing/hostfx/types.ts):
 * effects this computer runs on the console's USB audio, each slot routed
 * on the console and holding a chain of effects.
 */

import type { PlanText } from '../types'

export type HostFxKind = 'send' | 'insert'

/** Which console family a slot is planned for: the practice mixer is an X32; a WING has none yet. */
export type MixerFamily = 'x32' | 'xair'

/** X Air FX return N (1-4). */
export interface FxReturnTarget {
  kind: 'fxreturn'
  number: number
}

export type ReturnTo = number | 'aux' | FxReturnTarget

export interface HostFxRequest {
  kind: HostFxKind
  name: string
  bus?: number
  fxSend?: number
  channel?: number
  returnTo?: ReturnTo
  stereo?: boolean
  usbSend?: number
  usbReturn?: number
  rename?: boolean
}

/** USB channels (1-based) the engine reads, writes and copies through. */
export interface EngineMapping {
  inputs: number[]
  outputs: number[]
  passthrough: number[]
}

/** One console value a plan writes, with what it was and why. */
export interface RoutingChange {
  address: string
  value: string | number
  from: string | number | null
  purpose: PlanText
  fromText?: PlanText
  valueText?: PlanText
}

/** A USB send the person may give a slot when none is free (X Air). */
export interface UsbSendChoice {
  usb: number
  /** What the send carries now, as the console says it ("In 14 → Ch 11 'Vox'"). */
  carries: string
  rank: 1 | 2 | 3 | 4
  why: PlanText[]
  loses: PlanText[]
}

export interface HostFxPlan {
  slotId: string
  kind: HostFxKind
  mixerKind: MixerFamily
  name: string
  label: string
  changes: RoutingChange[]
  engine: EngineMapping
  notes: PlanText[]
  warnings: PlanText[]
  conflicts: PlanText[]
  occupied: PlanText[]
  needsChoice?: UsbSendChoice[]
  needsReturnChoice?: { usb: number; carries: PlanText }[]
}

export interface AppliedSlot {
  slotId: string
  name: string
  groupId: string
  applied: unknown[]
  skipped: unknown[]
  failed: { address: string; error: string } | null
  complete: boolean
  engine: EngineMapping
  notes: PlanText[]
  warnings: PlanText[]
}

export interface RemovedSlot {
  slotId: string
  failed: { address: string; error: string } | null
  notes: PlanText[]
  complete: boolean
}

/** A saved slot and whether the console still has its routing. */
export interface SlotRouting {
  slotId: string
  name: string
  label: string
  kind: HostFxKind
  /** "FX return 2, USB 13-14". */
  returnsOn: PlanText
  request: HostFxRequest
  engine: EngineMapping
  /** The effects in signal order: a built-in one's parameters by id (a choice by its index), unset ones at their defaults. */
  chain: ChainEffect[]
  groupId: string | null
  updatedAt: number
  state: 'ok' | 'lost' | 'unknown'
  problems: PlanText[]
  pingLeft: boolean
}

export interface HostFxRouting {
  consoleId: string
  slots: SlotRouting[]
}

/** A latency ping's answer. */
export interface SlotPing {
  slotId: string
  latency: {
    ms: number
    totalMs: number
    sampleRate: number
    bufferFrames: number
    chainLatency: number
    confidence: number
  }
}

/** One effect of a slot's chain, as saved. */
export interface ChainEffect {
  /** Unique in its chain: "plate", "plate-2". */
  id: string
  /** A built-in effect's id ("plate"), or an installed plug-in's ("vst3:…"). */
  effect: string
  bypass: boolean
  params: Record<string, number>
}

/** A built-in effect's parameter: a number in its unit, a choice, or a meter the effect writes. */
export interface EffectParamInfo {
  id: string
  name: string
  min?: number
  max?: number
  default?: number | string
  unit?: string
  choices?: string[]
  meter?: boolean
  help?: string
}

/** A built-in effect, as host_fx_effects describes it. */
export interface EffectInfo {
  id: string
  name: string
  category: string
  description: string
  useFor: string[]
  params: EffectParamInfo[]
  /** `name`: what the server takes; `label`: what a person reads (utils/effectInLanguage). */
  presets: { name: string; label?: string; description: string }[]
}

/** One of this computer's VST3 or CLAP effects, found by a scan. */
export interface InstalledPlugin {
  /** "vst3:…", "clap:…". */
  id: string
  name: string
  vendor: string
  format: string
  category: string
}

/** What an uploaded plug-in file installed: each bundle's plug-ins, or why the scan blocked it. */
export interface PluginInstall {
  installed: { path: string; plugins: InstalledPlugin[]; blocked?: string }[]
  scanning: boolean
}

/** The plug-in catalog as host_fx_plugins shows it, for managing what is installed. */
export interface PluginCatalog {
  plugins: (InstalledPlugin & { removable?: boolean })[]
  blocked: { path: string; reason: string }[]
  /** Not answered while plug-ins aren't allowed. */
  folders?: {
    path: string
    standard: boolean
    exists: boolean
    own?: boolean
  }[]
  scanning: boolean
}

export interface EffectsCatalog {
  effects: EffectInfo[]
  installed: {
    plugins: InstalledPlugin[]
    /** Why none show, for agents; `said`: the same for a person. */
    note?: string
    said?: PlanText
  }
}

/** An installed plug-in's state in a running chain. */
export interface PluginState {
  state: string
  message?: string
  hasEditor?: boolean
  editorOpen?: boolean
  paramCount?: number
}

/** An effect as the engine runs it now (host_fx_slots). */
export interface LiveEffect {
  id: string
  effect: string
  name: string
  bypass: boolean
  /** Gain reduction and other meters the effect writes, in dB. */
  meters: Record<string, number>
  cpu: { average: number; peak: number }
  latencyMs: number
  installed?: true
  format?: string
  plugin?: PluginState | null
}

export interface LiveSlot {
  slotId: string
  running: boolean
  problem: string | null
  latencyMs: number
  /** Installed plug-ins of the chain the engine skips: plug-ins are off on this computer. */
  pluginsOff: string[]
  /** Effects whose output went NaN or infinite in the last ten minutes: the engine silenced and reset them. */
  faulted: string[]
  chain: LiveEffect[]
}

/** The engine (it runs only while a slot has effects) and what each slot runs. */
export interface HostFxLive {
  engine: {
    state: 'stopped' | 'starting' | 'running' | 'error'
    message: string | null
    /** The sound card it plays through (utils/deviceText says it). */
    device: { id: string; sampleRate: number; bufferFrames: number } | null
    cpu?: { average: number; peak: number }
    dropouts?: number
    /** The audio process died: the slots run again (`restarting`), or it gave up (`failed`). */
    recovery: {
      state: 'restarting' | 'failed'
      attempt: number
      max: number
    } | null
  }
  slots: LiveSlot[]
}

/** A sound card on this computer (osc_list_audio_devices). */
export interface AudioDevice {
  id: string
  name: string
  host: string
  inputs: number
  outputs: number
  sampleRates: number[]
  defaultSampleRate: number | null
  bufferSizes: { min: number; max: number } | null
  /** Looks like the console's USB interface. */
  mixer: boolean
}

/** The sound card Host FX plays through (host_fx_settings). */
export interface HostFxInterface {
  /** '' = automatic: the console's USB interface. */
  deviceId: string
  sampleRate: number | null
  bufferFrames: number | null
}

/** Host FX's settings on this computer (host_fx_settings). */
export interface HostFxSettings {
  pluginsAllowed: boolean
  interface: HostFxInterface
  /** This person may allow installed plug-ins (an administrator). */
  canAllow: boolean
}

/** An installed plug-in's parameter (host_fx_params), in its own units. */
export interface PluginParam {
  id: number
  name: string
  group?: string
  unit: string
  min: number
  max: number
  default: number
  value: number
  /** The value as the plug-in shows it: "-12.0 dB". */
  text: string
  choices?: string[]
  readOnly?: boolean
  bypass?: boolean
}
