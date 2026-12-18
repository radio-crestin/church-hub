import {
  HARD_MAX_DB,
  HARD_MAX_LEVEL_DBFS,
  HARD_MAX_NOTCHES,
  MAX_STEP_DB,
  RING_OUT_DEFAULTS,
  type RingOutLimits,
} from './types'

/** The limits made safe: the ceiling, step, safety stop and notch count clamped, whatever was asked. */
export function safeLimits(
  limits: Partial<RingOutLimits> & { startDb: number },
): RingOutLimits {
  const given = Object.fromEntries(
    Object.entries(limits).filter(([, v]) => v !== undefined),
  ) as Partial<RingOutLimits>
  const merged = { ...RING_OUT_DEFAULTS, ...given } as RingOutLimits
  return {
    ...merged,
    maxDb: Math.min(merged.maxDb, HARD_MAX_DB),
    stepDb: Math.max(0.25, Math.min(merged.stepDb, MAX_STEP_DB)),
    backOffDb: Math.max(3, merged.backOffDb),
    maxLevelDbfs: Math.min(merged.maxLevelDbfs, HARD_MAX_LEVEL_DBFS),
    maxNotches: Math.max(1, Math.min(merged.maxNotches, HARD_MAX_NOTCHES)),
    framesPerStep: Math.max(3, Math.round(merged.framesPerStep)),
  }
}
