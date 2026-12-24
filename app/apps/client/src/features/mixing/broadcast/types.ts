/**
 * The broadcast mix (CH-299), as its tools answer: the livestream's own mix,
 * made on this computer from the console's USB inputs (docs/broadcast-mix.md).
 * A mirror of the server's `service/mixing/broadcast/types.ts`.
 */
import type { PlanText } from '../types'

export type Follow = 'console' | 'alwaysOn' | 'alwaysOff'
export type ContentMode = 'quiet' | 'speech' | 'song' | 'prayer'
export type OnAir = 'mix' | 'backup'
export type OutputTarget = 'obs' | 'relay' | 'none'

export type BroadcastNode =
  | { kind: 'channel' | 'group' | 'fx'; index: number }
  | { kind: 'master' }

export interface StripParams {
  trimDb: number
  invert: boolean
  delayMs: number
  faderDb: number
  pan: number
  group: number
  sendsDb: number[]
}

export interface Insert {
  id: string
  effect: string
  preset: string | null
  params: Record<string, number>
  bypass: boolean
  keyGroup: number | null
}

export interface Strip {
  name: string
  source: number
  follow: Follow
  strip: StripParams
  inserts: Insert[]
}

export interface Bus {
  name: string
  faderDb: number
  inserts: Insert[]
}

export interface DetectConfig {
  enabled: boolean
  speech: string[]
  team: string[]
  room: string[]
  teamDb: number
  teamMusicDb: number
  activeDb: number
  holdS: number
}

export interface Profile {
  name: string
  channels: { name: string; on: boolean }[]
  inserts: {
    at: string
    insert: string
    params: Record<string, number>
    bypass?: boolean
  }[]
}

export interface Rules {
  scenes: Record<string, string>
  modes: Partial<Record<'speech' | 'song' | 'prayer', string>>
}

export interface Output {
  target: OutputTarget
  port: number
  bitrateKbps: number
  backup: number[]
}

export interface BroadcastConfig {
  channels: Strip[]
  groups: Bus[]
  fx: Bus[]
  master: Bus
  targetLufs: number
  detect: DetectConfig
  profiles: Profile[]
  rules: Rules
  output: Output
}

export interface BroadcastLive {
  enabled: boolean
  onAir: OnAir
  manualProfile: string | null
}

export interface BroadcastSaved {
  config: BroadcastConfig
  live: BroadcastLive
}

export interface FeedStatus {
  id: OnAir
  port: number
  state: 'starting' | 'listening' | 'connected' | 'down'
  restarts: number
  droppedBlocks: number
  error: string | null
}

export interface OutputStatus {
  target: OutputTarget
  leg?: OnAir
  failovers?: number
  feeds?: FeedStatus[]
  obs?: {
    inputs: { name: string; exists: boolean; muted: boolean }[]
    failedOver: boolean
    otherAudio: string[]
  } | null
}

export interface ChannelStatus {
  name: string
  source: number
  follow: Follow
  consoleOpen: boolean
  profileAllows: boolean
  onAir: boolean
}

export interface InsertStatus {
  at: string
  node: BroadcastNode
  id: string
  effect: string
  bypass: boolean
  bypassedBy: 'tooSlow' | 'noModel' | null
  latencyMs: number
}

export interface BroadcastStatus {
  enabled: boolean
  running: boolean
  problem: string | null
  targetLufs: number
  latencyMs: number
  loudness?: {
    momentaryLufs: number
    shortTermLufs: number
    integratedLufs: number
    rangeLu: number
    truePeakDbtp: number
  }
  channels?: ChannelStatus[]
  inserts?: InsertStatus[]
  content?: { enabled: boolean; mode: ContentMode }
  profile?: {
    active: string | null
    by: 'manual' | 'scene' | 'mode' | null
    scene: string | null
  }
  output?: OutputStatus | null
  playback?: { name: string; positionS: number; durationS: number } | null
  solo?: { strips: string[]; mode: 'pfl' | 'afl' }
}

/** What a broadcast write answers. */
export interface BroadcastWrite {
  groupId: string
  changed: number
  skipped: { param: string; reason: string }[]
}

/** A file of AI Mixing's, chosen by hand: its name and its whole text. */
export interface AiMixingFile {
  name: string
  text: string
}

interface MixPart {
  name: string
  /** Its effects' ids, in order. */
  effects: string[]
}

/** A mix in short, before it is imported or replaced. */
export interface MixSummary {
  channels: (MixPart & { source: number })[]
  groups: MixPart[]
  fx: MixPart[]
  master: MixPart
  profiles: string[]
  rules: number
  listening: boolean
  targetLufs: number
}

export interface AiMixingPlan {
  found: true
  /** Where it was read: a folder of the server's computer, or files (`folder` null). */
  from: { folder: string | null; files: string[]; modifiedAt: number | null }
  fingerprint: string
  brings: MixSummary
  replaces: MixSummary
  /** The sound card and buffer it sets; null where they stay. */
  card: { now: string | null; next: string; sampleRate: number | null } | null
  buffer: { now: number; next: number } | null
  /** What can't come, or works another way here. */
  left: { said: PlanText; text: string }[]
  /** All of it is here already. */
  same: boolean
  blocked: 'live' | 'onAir' | null
}

/** What broadcast_import_plan answers; not found: the folders it looked in. */
export type AiMixingLook = AiMixingPlan | { found: false; looked: string[] }
