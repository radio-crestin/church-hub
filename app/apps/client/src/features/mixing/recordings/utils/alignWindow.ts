import type { LoopRegion } from '../types'

/** How much is read from the playhead when no loop is chosen. */
export const ALIGN_WINDOW_MS = 5000

/** The section two mics are lined up over: the loop when there is one, else 5 s from the playhead. */
export function alignWindow(
  loop: LoopRegion | null,
  positionMs: number,
  durationMs: number,
): { fromMs: number; toMs: number } {
  if (loop) return { fromMs: loop.startMs, toMs: loop.endMs }
  const fromMs = Math.max(0, Math.min(positionMs, durationMs - ALIGN_WINDOW_MS))
  return { fromMs, toMs: Math.min(durationMs, fromMs + ALIGN_WINDOW_MS) }
}
