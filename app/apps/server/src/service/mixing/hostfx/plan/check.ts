import { MixingInputError } from '../../console/mixingErrors'
import type { PlanText } from '../../planText/planText'

/** A request the planner can't route: the caller's to fix (400); `said` when the app can ask it. */
export function check(
  condition: unknown,
  message: string,
  said?: PlanText,
): asserts condition {
  if (!condition) throw new MixingInputError(message, said)
}

/** An integer 1-`max`. */
export function inRange(
  value: number | undefined,
  max: number,
): value is number {
  return (
    value !== undefined && Number.isInteger(value) && value >= 1 && value <= max
  )
}
