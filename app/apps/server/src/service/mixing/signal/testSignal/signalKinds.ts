/** The signals a phone plays at a mic: pink noise, a log sweep, a steady tone and a voice sample. */
export const SIGNAL_KINDS = [
  'pink-noise',
  'sweep',
  'tone',
  'voice',
  'voice-synthetic',
] as const

export type SignalKind = (typeof SIGNAL_KINDS)[number]

export interface SignalSpec {
  kind: SignalKind
  /** Length in seconds (it loops on the phone). */
  seconds?: number
  /** Tone frequency, Hz. */
  hz?: number
  /** Sweep range, Hz. */
  fromHz?: number
  toHz?: number
  /** Peak level, dBFS. */
  peakDbfs?: number
  sampleRate?: number
}

export const SIGNAL_DEFAULTS = {
  seconds: 10,
  hz: 1000,
  fromHz: 20,
  toHz: 20000,
  peakDbfs: -3,
  sampleRate: 48000,
}

/**
 * Loudness of the voice sample: levelled to a -1 dBFS peak and about -14 dBFS
 * RMS, so a phone plays it loudly at a modest volume, where its speaker
 * doesn't limit. The other signals are already loud for their peak.
 */
export const VOICE_LEVEL = { peakDbfs: -1, rmsDbfs: -14 }
