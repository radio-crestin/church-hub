import { stateAt } from './stateAt'
import type { Moment, StoredTimeline, TimelineState } from './types'

/** The scene of a recording at a moment: "start", "end", or ms from its start; `atMs` null for the end. */
export function sceneAt(
  timeline: StoredTimeline & { state: TimelineState },
  at: Moment,
): { lines: string[]; atMs: number | null; applied: number } {
  if (at === 'start') {
    return { lines: timeline.state.lines, atMs: 0, applied: 0 }
  }
  const atMs = at === 'end' ? Infinity : at
  return {
    ...stateAt(timeline.state, timeline.changes, atMs),
    atMs: at === 'end' ? null : at,
  }
}
