import type { HeardBeeps } from './hearBeeps'
import { measureDelay } from './measureDelay'
import { AUDIO_OFFSET_MAX_MS, AUDIO_OFFSET_MIN_MS } from './planSync'
import type { SyncPlan, SyncRun } from '../types'

/** A camera the first round measured, with its flashes. */
export interface SeenCamera {
  flashes: number[]
  /** Render Delay the plan adds to what it had during the test. */
  addedMs: number
}

type Other = NonNullable<SyncRun['other']>

/**
 * The second round: the sync offset that lines the other sound up with the cameras as the plan leaves them. The
 * middle one of the cameras decides; no usable round leaves the plan without it, and says why.
 */
export function measureOther(
  other: Other,
  { at }: HeardBeeps,
  cameras: SeenCamera[],
  expected: number,
  frameMs: number,
): { other: Other; planned?: SyncPlan['other'] } {
  const wanted = cameras
    .map((camera) => ({
      ...camera,
      ...measureDelay(at, camera.flashes, expected, frameMs),
    }))
    .filter((camera) => camera.confidence !== 'low')
    .map(({ delayMs, addedMs }) => other.syncOffsetMs + delayMs + addedMs)
    .sort((a, b) => a - b)
  const toMs = Math.round(wanted[wanted.length >> 1] ?? Number.NaN)
  if (Number.isNaN(toMs)) {
    return { other: { ...other, problem: 'Its beeps did not reach OBS.' } }
  }
  if (toMs < AUDIO_OFFSET_MIN_MS || toMs > AUDIO_OFFSET_MAX_MS) {
    const problem = `It would need ${toMs} ms, more than OBS allows.`
    return { other: { ...other, problem } }
  }
  return {
    other,
    planned: { name: other.name, fromMs: other.syncOffsetMs, toMs },
  }
}
