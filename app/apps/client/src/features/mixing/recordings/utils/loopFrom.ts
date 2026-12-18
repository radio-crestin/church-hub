import type { LoopRegion } from '../types'

/** How long a loop set from the keyboard is, before its edges are moved. */
const NEW_LOOP_MS = 10_000

/** A loop set from the keyboard: from the playhead, 10 s long, inside the recording. */
export function loopFrom(positionMs: number, durationMs: number): LoopRegion {
  const endMs = Math.min(durationMs, Math.round(positionMs) + NEW_LOOP_MS)
  return { startMs: Math.max(0, endMs - NEW_LOOP_MS), endMs }
}
