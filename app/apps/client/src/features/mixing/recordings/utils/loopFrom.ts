import type { LoopRegion } from '../types'

/** The shortest section set without a drag, before its ends are moved. */
const NEW_LOOP_MS = 10_000
/** Of what is on screen: long enough to see it and to take hold of its ends. */
const OF_VISIBLE = 1 / 8

/** A section set without a drag: from the playhead, an eighth of the time on screen (10 s at least), inside the recording. */
export function loopFrom(
  positionMs: number,
  durationMs: number,
  visibleMs: number,
): LoopRegion {
  const lengthMs = Math.round(Math.max(NEW_LOOP_MS, visibleMs * OF_VISIBLE))
  const endMs = Math.min(durationMs, Math.round(positionMs) + lengthMs)
  return { startMs: Math.max(0, endMs - lengthMs), endMs }
}
