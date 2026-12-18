import type { PlanText } from '../../planText/planText'
import type { PeqBand, SpeakerSuggestions } from '../store/types'

/** One analysed speaker: its response at the mic positions, averaged, and what the analysis suggests. */
export interface SpeakerResponse {
  speakerId: string
  name: string
  role: string | null
  freqHz: number[]
  measuredDb: number[]
  /** The level the EQ aims for at each frequency, when the analysis set one. */
  targetDb: number[] | null
  suggestions: SpeakerSuggestions
  /** The bands now on the console from this measurement: a person's own, else the suggestions. Null when none are applied. */
  appliedPeq: PeqBand[] | null
}

/** A peak or dip the measurement found, with the room mode it sits near. */
export interface MeasuredMode {
  type: 'peak' | 'dip'
  freqHz: number
  gainDb: number
  label: string | null
}

/** An analysed measurement as the Rooms view and agents read it. */
export interface MeasurementResultsView {
  measurementId: string
  /** False until measure_analyze wrote results.json. */
  analysed: boolean
  speakers: SpeakerResponse[]
  modes: MeasuredMode[]
  /** Reverb time per octave band (Hz → seconds), the mid-band average and the room's target. */
  rt60: {
    bands: { freqHz: number; seconds: number }[]
    midSeconds: number | null
    targetMidSeconds: number | null
  } | null
  alignment: {
    referenceSpeakerId: string | null
    /** speakerId → the delay to add (ms). */
    delaysMs: Record<string, number>
    reliable: boolean
    unreliableBecause: string[]
    /** The reasons as the app says them, in the same order (none in an older analysis). */
    unreliableTexts: PlanText[]
  } | null
  /** ISO time of the last apply, while corrections from it are on the console. */
  correctionsAppliedAt: string | null
}
