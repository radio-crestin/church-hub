import {
  getSceneSchema,
  parseScene,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import { activeSoloLoop } from './activeSoloLoop'
import { checkSoloLoop } from './checkSoloLoop'
import type { ConsoleRead } from './types'
import type { ConsoleKind } from '../types'

export interface SceneGuard {
  /** Why the scene would leave the loop unsafe: refuse it unless the person confirms. */
  refusals: string[]
  warnings: string[]
}

/** A whole scene going to the console (a scene push, a backup or snapshot restore): what it would leave the loop as. */
export function guardSceneWrite(
  kind: ConsoleKind,
  lines: string[],
): SceneGuard {
  const loop = activeSoloLoop()
  if (!loop) return { refusals: [], warnings: [] }
  const schema = getSceneSchema(kind === 'xair' ? 'xair' : 'x32')
  const scene = parseScene(lines)
  const read: ConsoleRead = (address) => {
    const at = schema.locate(address)
    const meta = schema.meta(address)
    const token = at && scene.get(at.node)?.[at.index]
    return typeof token === 'string' && meta
      ? scnTokenToHuman(token, meta)
      : undefined
  }
  const { problems } = checkSoloLoop(read, kind, loop)
  return {
    refusals: problems
      .filter((p) => p.severity === 'danger')
      .map((p) => `This would leave the solo loop unsafe: ${p.what}`),
    warnings: problems
      .filter((p) => p.severity === 'warning')
      .map((p) => p.what),
  }
}
