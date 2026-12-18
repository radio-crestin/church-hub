/**
 * What a channel's gain is set for. Church Hub keeps no per-input roles (AI Mixing's console plan): playback and a
 * click are told by their name and set hotter; every other source has AI Mixing's default target.
 */
export type GainRole = 'playback' | 'click' | 'source'

export interface GainInput {
  channel: number
  name: string
  role: GainRole
  /** Over the whole recording (or the stretch analysed). */
  peakDbfs: number
  p99Dbfs: number
  /** The input's preamp gain when it was recorded, and now. */
  gainThenDb?: number
  gainNowDb?: number
  /** "the recording of 2026-10-18" */
  from: string
}

export interface GainSuggestion {
  channel: number
  name: string
  role: GainRole
  /** The role's target for the 99th percentile of 100 ms peaks. */
  targetDbfs: [number, number]
  peakDbfs: number
  p99Dbfs: number
  gainThenDb: number | null
  gainNowDb: number | null
  /** Where its loudest part would peak at today's gain, when today's gain is known. */
  peakNowDbfs: number | null
  /** The gain to set, after at most one 6 dB move from today's; null when no gain is known. */
  suggestedGainDb: number | null
  /** Change from today's gain (or from the recording's, when today's is unknown). 0: leave it. */
  changeDb: number
  /** More to go after this move, in the same direction (the 6 dB limit). */
  remainingDb: number
  /** How far under full scale the peak lands after the change. */
  headroomDb: number
  reason: string
  warnings: string[]
}

/** A channel's preamp: its number as Church Hub names it (headamp:N) and its gain. */
export interface InputGain {
  input?: number
  gainDb?: number
}
