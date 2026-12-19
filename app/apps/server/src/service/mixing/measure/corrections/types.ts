import type { SpeakerSuggestions } from '../store/types'

/** Which suggestions to apply. */
export interface CorrectionChoice {
  eq: boolean
  gain: boolean
  delay: boolean
  polarity: boolean
}

export interface CorrectionOptions {
  /** Default: every analysed speaker. */
  speakerIds?: string[]
  apply: CorrectionChoice
  /** X32: speakerId → the output socket (1-16) feeding it, for delay and polarity. */
  physicalOutputs?: Record<string, number>
  /** Main L and R share one EQ: the speaker whose suggested EQ goes on it. */
  mainEqFrom?: string
  /** speakerId → what a person set instead (the EQ points dragged in the Acoustics tab): replaces the suggestions field by field. */
  override?: Record<string, CorrectionOverride>
}

/** A person's own values for one speaker, in place of the analysis's. */
export type CorrectionOverride = Pick<
  SpeakerSuggestions,
  'peq' | 'gainDb' | 'delayMs'
>
