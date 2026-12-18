import type { SceneFamily } from './types'
import type { ConsoleKind } from '../types'

/** The scene layout a console follows: the practice mixer is an X32. */
export function sceneFamily(kind: ConsoleKind): SceneFamily {
  return kind === 'xair' ? 'xair' : 'x32'
}
