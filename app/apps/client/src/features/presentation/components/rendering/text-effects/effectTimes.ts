/** Units never start further apart than this part of the effect's time. */
const LONGEST_STEP = 0.14

/**
 * How an effect's time is shared: each unit moves for `unitMs`, and the last
 * one starts `spreadMs` after the first. A long text starts its units closer
 * together instead of taking longer; a short one is done sooner.
 */
export function effectTimes(units: number, durationMs: number, share: number) {
  const unitMs = durationMs * share
  return {
    unitMs,
    spreadMs: Math.min(
      durationMs - unitMs,
      (units - 1) * durationMs * LONGEST_STEP,
    ),
  }
}
