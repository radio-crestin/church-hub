/** One analyser frame: each bin's centre frequency (Hz, rising) and level (dB), and when it came (ms). */
export interface SpectrumFrame {
  hz: number[]
  db: number[]
  atMs: number
}

/** "feedback": growing (a runaway); "ringing": holding, about to take off. */
export type FeedbackVerdict = 'feedback' | 'ringing'

export interface FeedbackCandidate {
  hz: number
  /** Its level in the last frame, dB. */
  levelDb: number
  /** Above the neighbouring third of an octave, dB. */
  prominenceDb: number
  /** Above the strongest of 2×, 3×, ½× and ⅓× its frequency (a voice or an instrument has strong harmonics), dB. */
  harmonicDb: number
  /** Share of the frames it stood out in. */
  persistence: number
  /** How fast it grows, dB per second. */
  growthDbPerS: number
  verdict: FeedbackVerdict
}

export interface DetectOptions {
  /** A peak must stand this far above the neighbouring third of an octave… */
  minProminenceDb: number
  /** …and this far above the frame's median… */
  minAboveMedianDb: number
  /** …and above its harmonics and the tone it could be a harmonic of (lower: music gets flagged). */
  minHarmonicDb: number
  /** Share of the frames it must stand out in. */
  minPersistence: number
  /** Growth that means it is running away, dB/s. */
  runawayDbPerS: number
  /** Two peaks closer than this are one, octaves. */
  mergeOctaves: number
}

export const DETECT_DEFAULTS: DetectOptions = {
  minProminenceDb: 12,
  minAboveMedianDb: 15,
  minHarmonicDb: 10,
  minPersistence: 0.7,
  runawayDbPerS: 3,
  mergeOctaves: 1 / 12,
}

/**
 * A peak the mic heard that isn't the loop's: mains hum, there before the first raise and not lifted by it, or one that
 * didn't fall when the gain came down (a voice or an instrument near the mic).
 */
export interface StandingPeak {
  hz: number
  levelDb: number
  /** What the mic heard there before the first raise, dB. */
  beforeDb: number
  why: 'hum' | 'already there' | 'not the loop'
}

/** One frame's peak that stands out. */
export interface Peak {
  hz: number
  db: number
  prominenceDb: number
  harmonicDb: number
}
