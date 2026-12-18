import type { MeasureStep } from './types'
import type { MixValue } from '../types'

/** A step as a mix value, by its console address. */
export const asChange = (step: MeasureStep): MixValue => ({
  target: { kind: 'console' },
  param: step.address,
  value: step.value,
})
