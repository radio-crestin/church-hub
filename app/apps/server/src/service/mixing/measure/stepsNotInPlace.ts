import { asChange } from './asChange'
import type { MeasureStep } from './types'
import { sameMixValue } from '../changes/undo/sameMixValue'
import { readMixValues } from '../console/readMixValues'
import type { MixParamValue } from '../types'

/** The steps the console doesn't hold yet. */
export async function stepsNotInPlace(
  steps: MeasureStep[],
): Promise<MeasureStep[]> {
  const now = await readMixValues(steps.map(asChange))
  return steps.filter(
    (step, i) => !sameMixValue(now[i] as MixParamValue, step.value),
  )
}
