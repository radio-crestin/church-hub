import type { PlanText } from '../../types'

/** One EQ band as consoles and measure_apply_corrections take it. */
export interface PeqBand {
  type: 'PEQ' | 'LShv' | 'HShv'
  freqHz: number
  gainDb: number
  q: number
  /** Why it was suggested, in English: "cut room resonance around 48 Hz". */
  reason?: string
  /** The reason as the app says it (room-acoustics' key and params). */
  reasonText?: PlanText
}

/** A frequency response: level in dB at each frequency. */
export interface ResponseCurve {
  freqHz: number[]
  db: number[]
}

/** A peak or dip the measurement found, with the room mode it sits near. */
export interface RoomMode {
  type: 'peak' | 'dip'
  freqHz: number
  gainDb: number
  label: string | null
}

/** What the analysis suggests for one speaker. */
export interface SpeakerSuggestions {
  peq?: PeqBand[]
  delayMs?: number
  invertPolarity?: boolean
  gainDb?: number
}

/** One analysed speaker (measure_get_results). */
export interface SpeakerResponse {
  speakerId: string
  name: string
  role: string | null
  freqHz: number[]
  measuredDb: number[]
  targetDb: number[] | null
  suggestions: SpeakerSuggestions
  /** The bands on the console from this measurement; null when none are applied. */
  appliedPeq: PeqBand[] | null
}

/** An analysed measurement (measure_get_results). */
export interface MeasurementResults {
  measurementId: string
  analysed: boolean
  speakers: SpeakerResponse[]
  modes: RoomMode[]
  rt60: {
    bands: { freqHz: number; seconds: number }[]
    midSeconds: number | null
    targetMidSeconds: number | null
  } | null
  alignment: {
    referenceSpeakerId: string | null
    delaysMs: Record<string, number>
    reliable: boolean
    unreliableBecause: string[]
    /** The reasons as the app says them, in the same order (none in an older analysis). */
    unreliableTexts?: PlanText[]
  } | null
  correctionsAppliedAt: string | null
}
