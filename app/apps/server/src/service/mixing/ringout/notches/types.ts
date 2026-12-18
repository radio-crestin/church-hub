import type { StripTarget } from '../../types'

/** A narrow cut against feedback on an output's parametric EQ. */
export interface Notch {
  hz: number
  /** Negative, dB. */
  gainDb: number
  q: number
  /** The EQ band it sits in (1-based), once written. */
  band?: number
}

export interface NotchOptions {
  /** A new notch's depth, dB (negative). */
  firstDepthDb: number
  /** Each time the same frequency rings again, this much deeper. */
  deepenDb: number
  /** Never deeper than this. */
  maxDepthDb: number
  /** Narrow: Q 8 is about 1/6 octave wide. */
  q: number
}

export const NOTCH_DEFAULTS: NotchOptions = {
  firstDepthDb: -4,
  deepenDb: -3,
  maxDepthDb: -12,
  q: 8,
}

export interface EqBand {
  band: number
  type: string
  hz: number
  gainDb: number
  q: number
}

/** An output's EQ as the run knows it: kept current as notches go in. */
export interface OutputEq {
  output: StripTarget
  on: boolean
  bands: EqBand[]
}
