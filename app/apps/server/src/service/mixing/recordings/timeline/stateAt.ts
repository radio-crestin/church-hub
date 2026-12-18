import { getSceneSchema, parseScene, sceneToLines } from '@church-hub/mixer-osc'

import { applyToScene } from './applyToScene'
import { byTime } from './byTime'
import type { MixerChange, TimelineState } from './types'

/** The scene at `atMs`: the start state with every change up to then applied. */
export function stateAt(
  state: TimelineState,
  changes: MixerChange[],
  atMs: number,
): { lines: string[]; applied: number } {
  const schema = getSceneSchema(state.family)
  const scene = parseScene(state.lines)
  let applied = 0
  for (const change of byTime(changes)) {
    if (change.t > atMs) break
    if (applyToScene(scene, change.address, change.new, schema)) applied++
  }
  return { lines: sceneToLines(scene), applied }
}
