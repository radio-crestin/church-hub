import type { MixParamValue } from '../types'

/** One console value a measurement writes (its routing, a correction), and why. */
export interface MeasureStep {
  address: string
  value: MixParamValue
  purpose: string
}
