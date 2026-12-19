import { getTimeline } from './getTimeline'
import { stateAt } from './stateAt'
import type { SceneFamily } from './types'

/** The console's state (.scn lines) at `atMs` of a recording, or null when it was recorded without its mixer state. */
export function mixerStateAt(
  recordingId: string,
  atMs: number,
): { lines: string[]; family: SceneFamily } | null {
  const { state, changes } = getTimeline(recordingId)
  if (!state) return null
  return { lines: stateAt(state, changes, atMs).lines, family: state.family }
}
