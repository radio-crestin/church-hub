import { MixingInputError } from '../../console/mixingErrors'

/** A request the planner can't route: the caller's to fix (400). */
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new MixingInputError(message)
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
