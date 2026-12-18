import type { SceneUse } from '../types'

export type UseRank = 'program' | 'visible' | 'hidden' | 'unused'

/** The ranks the stream hears: on program, else visible in some scene. */
export const USED_RANKS: UseRank[] = ['program', 'visible']

/** How much the stream uses an input: on program (or global), visible in a scene, hidden, or in none. */
export function useRank(use: SceneUse): UseRank {
  if (use.global || use.onProgram) return 'program'
  if (use.usedInScenes.length) return 'visible'
  return use.hiddenInScenes.length ? 'hidden' : 'unused'
}
