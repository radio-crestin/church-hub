import type { MeasureStep } from '../types'

/** One step per address, the last one given winning (a feed overrides the channel's "send off"). */
export function mergeSteps(steps: MeasureStep[]): MeasureStep[] {
  return [...new Map(steps.map((step) => [step.address, step])).values()]
}
