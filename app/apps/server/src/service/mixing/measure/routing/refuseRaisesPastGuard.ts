import { MAX_LEVEL_STEP_DB } from '../../changes/guard/safetyLimits'
import { MixingInputError } from '../../console/mixingErrors'
import { mixParamOfAddress } from '../../console/mixParamOfAddress'
import type { MixWriter } from '../../tools/types'
import type { MixParamValue } from '../../types'
import type { MeasureStep } from '../types'

/**
 * The routing is written as the user's rule, so its mutes and sends to -∞
 * pass the safety guard; a level it raises never does. An agent's routing
 * that would raise a level more than MAX_LEVEL_STEP_DB at once is refused
 * here, naming what the user brings up first. A person writes freely.
 */
export function refuseRaisesPastGuard(
  writer: MixWriter,
  steps: MeasureStep[],
  current: MixParamValue[],
): void {
  if (writer.source !== 'ai' && writer.source !== 'automation') return
  const raises = steps.flatMap((step, i) =>
    mixParamOfAddress(step.address).param === 'level' &&
    Number(step.value) - Number(current[i]) > MAX_LEVEL_STEP_DB
      ? [
          `${step.address} from ${current[i]} to ${step.value} dB (${step.purpose})`,
        ]
      : [],
  )
  if (raises.length === 0) return
  throw new MixingInputError(
    `The test routing would raise ${raises.join('; ')}: an agent may raise a level ${MAX_LEVEL_STEP_DB} dB at most. Ask the user to bring ${raises.length === 1 ? 'it' : 'them'} up to near 0 dB on the console, then measure again.`,
  )
}
