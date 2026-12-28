/**
 * A virtual mixer's mix (CH-299), first made for the livestream: mixed on
 * this computer from its sound inputs and the console's USB ones, apart from
 * the hall's. The server
 * owns its setup (`BroadcastConfig`, saved in app_settings) and sends it whole
 * to the audio process's `broadcast` module (docs/broadcast-mix.md).
 */

import type { ConsoleAudioDevice } from '../recordings/consoleAudioDevices'

export type Follow = 'console' | 'alwaysOn' | 'alwaysOff'
export type ContentMode = 'quiet' | 'speech' | 'song' | 'prayer'
export type OnAir = 'mix' | 'backup'
export type OutputTarget = 'obs' | 'relay' | 'none'

/** A channel, group or effects bus by its place (0-based), or the master: how the engine names them. */
export type BroadcastNode =
  | { kind: 'channel' | 'group' | 'fx'; index: number }
  | { kind: 'master' }

/** A point of a strip: before its inserts, after insert `after` (0-based), or after its fader. */
export type Stage = 'input' | 'output' | 'monitor' | { after: number }

export interface StripParams {
  trimDb: number
  invert: boolean
  delayMs: number
  faderDb: number
  pan: number
  /** The group it feeds (0-based). */
  group: number
  /** Post-fader sends to the effects buses, dB (−90 or lower: off). */
  sendsDb: number[]
}

export interface Insert {
  id: string
  /** A Host FX built-in effect's id (`ss-eq`, `vocal-opto`…). */
  effect: string
  preset: string | null
  params: Record<string, number>
  bypass: boolean
  /** A group whose sum drives its sidechain (ducking), 0-based. */
  keyGroup: number | null
}

/** A sound input of this computer (a microphone, line in, a USB card), by the audio process's id for it. */
export interface InputDevice {
  id: string
  /** Its name, to find it by when its id changed, and to say which one is missing. */
  name: string
}

/** A channel: one input of a sound card. */
export interface Strip {
  name: string
  /** The computer's sound input it comes from; absent: the console's USB. */
  device?: InputDevice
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

export interface ProfileInsert {
  at: string
  insert: string
  params: Record<string, number>
  bypass?: boolean
}

export interface Profile {
  name: string
  channels: { name: string; on: boolean }[]
  inserts: ProfileInsert[]
}

export interface Rules {
  /** OBS scene → profile (or `auto`). */
  scenes: Record<string, string>
  modes: Partial<Record<'speech' | 'song' | 'prayer', string>>
}

export interface Output {
  target: OutputTarget
  /** The feed's port on 127.0.0.1; 0: none chosen yet. */
  port: number
  /** Of the sound the relay gets; OBS gets it uncompressed. */
  bitrateKbps: number
  /** USB inputs (1-based, one or two) the backup leg is made of. */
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

/** What runs now and isn't a setup: kept across restarts, never in a configuration. */
export interface BroadcastLive {
  enabled: boolean
  onAir: OnAir
  manualProfile: string | null
}

export interface BroadcastSaved {
  config: BroadcastConfig
  live: BroadcastLive
}

/**
 * The sound card settings the mix runs on. They are not the mix's own (the recordings and Host FX use them too), so
 * they are saved where those are.
 */
export interface BroadcastCard {
  /** The card saved for each console, by its id; none: its USB interface. */
  consoles: Record<string, ConsoleAudioDevice>
  /** Samples per buffer. */
  bufferFrames: number
}

/** All a broadcast mix change may write: its setup, its live state and its card. */
export interface BroadcastState extends BroadcastSaved {
  card: BroadcastCard
}

export interface ProfileStatus {
  active: string | null
  by: 'manual' | 'scene' | 'mode' | null
  scene: string | null
  manual: string | null
}

export interface FeedStatus {
  id: 'mix'
  port: number
  state: 'starting' | 'listening' | 'connected' | 'down'
  restarts: number
  droppedMs: number
  /** When the first sound its reader got reached the feed (epoch ms, OBS's feed only). */
  firstSoundAtMs: number | null
  error: string | null
}

export interface ObsFeedStatus {
  inputs: { name: string; exists: boolean; muted: boolean }[]
  /** Unmuted audio inputs that aren't the broadcast's: the stream may carry the sound twice. */
  otherAudio: string[]
}

export interface OutputStatus {
  target: OutputTarget
  mode: OnAir
  leg: OnAir
  sinceMs: number
  failovers: number
  missedBlocks: number
  /** The card's clock against this computer's, in parts per million; null before it is known. */
  cardPpm: number | null
  /** How far the card's own count ran ahead of this computer's clock since the feed began, in ms. */
  cardAheadMs: number | null
  feeds: FeedStatus[]
  latencyMs: {
    mixMs: number
    queueMs: number
    /** How far behind the feed keeps its reader. */
    feedMs: number
    totalMs: number
  }
  obs?: ObsFeedStatus
}

export interface BroadcastEvent {
  at: number
  kind: string
  message: string
}

export interface RenderState {
  state: 'idle' | 'running' | 'done' | 'failed'
  progress: number
  recordingId: string | null
  report: unknown | null
  error: string | null
  out: string | null
}

/** `broadcast.status` as the engine answers it, with what the server adds. */
export interface BroadcastStatus {
  enabled: boolean
  running: boolean
  /** Switched on, and not playing yet: its sound cards are being opened. */
  starting: boolean
  problem: string | null
  deviceId: string | null
  sampleRate: number
  latencyMs: number
  [key: string]: unknown
}
