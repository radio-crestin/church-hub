import type {
  BroadcastConfig,
  BroadcastLive,
  DetectConfig,
  Insert,
  Output,
  StripParams,
} from './types'

/** Loudness a stream is mixed to (YouTube and Facebook play at about −14 to −16 LUFS). */
export const TARGET_LUFS = -16
/** At or below this a fader or send is off. */
export const OFF_DB = -90
export const MAX_CHANNELS = 32
export const MAX_GROUPS = 8
export const MAX_FX = 4
export const MAX_INSERTS = 8

export const DETECT_DEFAULTS: DetectConfig = {
  enabled: false,
  speech: [],
  team: [],
  room: [],
  teamDb: 25,
  teamMusicDb: 15,
  activeDb: 15,
  holdS: 6,
}

export const OUTPUT_DEFAULTS: Output = {
  target: 'none',
  port: 0,
  bitrateKbps: 192,
  backup: [],
}

export const LIVE_DEFAULTS: BroadcastLive = {
  enabled: false,
  onAir: 'mix',
  manualProfile: null,
}

export const STRIP_DEFAULTS: StripParams = {
  trimDb: 0,
  invert: false,
  delayMs: 0,
  faderDb: 0,
  pan: 0,
  group: 0,
  sendsDb: [OFF_DB, OFF_DB, OFF_DB, OFF_DB],
}

export const INSERT_DEFAULTS: Omit<Insert, 'id' | 'effect'> = {
  preset: null,
  params: {},
  bypass: false,
  keyGroup: null,
}

/** A new broadcast mix: no channels yet, the four usual groups, the master. */
export function defaultBroadcastConfig(): BroadcastConfig {
  return {
    channels: [],
    groups: ['Speech', 'Vocals', 'Instruments', 'Room'].map((name) => ({
      name,
      faderDb: 0,
      inserts: [],
    })),
    fx: [],
    master: { name: 'Master', faderDb: 0, inserts: [] },
    targetLufs: TARGET_LUFS,
    detect: { ...DETECT_DEFAULTS },
    profiles: [],
    rules: { scenes: {}, modes: {} },
    output: { ...OUTPUT_DEFAULTS },
  }
}
