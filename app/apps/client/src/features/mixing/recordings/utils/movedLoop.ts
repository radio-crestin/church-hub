import type { LoopRegion } from '../types'

/** The shortest loop: a drag shorter than this is a click, and an edge moved by a key stops this far from the other. */
export const MIN_LOOP_MS = 250

/** The loop with one edge moved to `ms`, kept inside the recording and at least MIN_LOOP_MS long. */
export function movedLoop(
  loop: LoopRegion,
  edge: 'start' | 'end',
  ms: number,
  durationMs: number,
): LoopRegion {
  return edge === 'start'
    ? {
        startMs: Math.round(
          Math.min(loop.endMs - MIN_LOOP_MS, Math.max(0, ms)),
        ),
        endMs: loop.endMs,
      }
    : {
        startMs: loop.startMs,
        endMs: Math.round(
          Math.max(loop.startMs + MIN_LOOP_MS, Math.min(durationMs, ms)),
        ),
      }
}
