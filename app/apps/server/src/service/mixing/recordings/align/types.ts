import type { PlanText } from '../../planText/planText'
import type { MixValue } from '../../types'

/** Two mics on one source, lined up. */
export interface Alignment {
  /** How much later B arrives than A, ms (negative: B is earlier). */
  delayMs: number
  lagSamples: number
  /** Opposite polarity: flip one of the two. */
  inverted: boolean
  /** How alike the two are once lined up, 0..1; under RELIABLE_CORRELATION the answer is unreliable. */
  correlation: number
}

/** What lining them up writes on the console, and what someone has to do by hand. */
export interface AlignmentPlan {
  changes: (MixValue & { purpose: PlanText })[]
  /** Said in the person's language (plan.align.*). */
  manual: PlanText[]
}

/** Under this the two hear different things (bleed, noise, another source): the answer is a guess. */
export const RELIABLE_CORRELATION = 0.3
/** At most this far apart: about 7 m of air. */
export const MAX_LAG_MS = 20
/** Sound in air, cm per ms. */
export const CM_PER_MS = 34.3
/** The X32's shortest channel delay. */
export const MIN_CHANNEL_DELAY_MS = 0.3
/** Under this, the two arrive together. */
export const SAME_TIME_MS = 0.1
