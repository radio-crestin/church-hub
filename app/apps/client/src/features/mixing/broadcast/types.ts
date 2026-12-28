/**
 * A virtual mixer (CH-299, CH-421), as its tools answer: made on this
 * computer from the console's USB inputs and its own (docs/broadcast-mix.md).
 * A mirror of the server's `service/mixing/broadcast/types.ts`.
 */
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
  /** The sound input of this computer it takes; none: the console over USB. */
  device?: { id: string; name: string }
  /** Which of the card's inputs, 1-based. */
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
  id: 'mix'
  port: number
  state: 'starting' | 'listening' | 'connected' | 'down'
  restarts: number
  droppedMs: number
  error: string | null
}

export interface OutputStatus {
  target: OutputTarget
  leg?: OnAir
  failovers?: number
  feeds?: FeedStatus[]
  obs?: {
    inputs: { name: string; exists: boolean; muted: boolean }[]
    otherAudio: string[]
  } | null
}

export interface ChannelStatus {
  name: string
  /** Which of the mix's sound cards its input is on (BroadcastStatus.cards). */
  card: number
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

/** A sound card of the running mix, the one it runs on first. */
export interface CardStatus {
  /** `lost`: unplugged, or taken by another program; `missing`: not on this computer now. */
  state: 'running' | 'lost' | 'missing'
}

export interface BroadcastStatus {
  enabled: boolean
  running: boolean
  /** Switched on, and not playing yet: its sound cards are being opened. */
  starting: boolean
  /** Why it stopped by itself, while it is started again. */
  problem: 'streamLost' | 'mixFailed' | 'processExited' | null
  cards?: CardStatus[]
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
