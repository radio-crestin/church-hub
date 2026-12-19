import type { CaptureSetup } from '../../capture/types'
import { MixingInputError } from '../../console/mixingErrors'

/** Refuses a setup whose last real level check heard nothing or clipped: the computer gets no usable mic. */
export function refuseBrokenLevelCheck(setup: CaptureSetup): void {
  const check = setup.lastLevelCheck
  if (!check || check.source === 'simulated') return
  if (check.verdict !== 'no-signal' && check.verdict !== 'clipping') return
  throw new MixingInputError(
    `The last level check of ${setup.name} (${check.date.slice(0, 16).replace('T', ' ')}) found ${check.verdict}: ${check.advice} Fix that and run capture_level_check again before measuring.`,
  )
}
