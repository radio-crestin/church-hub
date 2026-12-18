import { SYNC_SCENE } from '../sync/syncScene'
import type { SceneUse } from '../types'

/** "hidden in every scene", "hidden in Intro", "in no scene". */
export function unusedText(use: SceneUse, scenes: string[]): string {
  if (use.hiddenInScenes.length === 0) return 'in no scene'
  const all = scenes.filter((s) => s !== SYNC_SCENE)
  return all.every((s) => use.hiddenInScenes.includes(s))
    ? 'hidden in every scene'
    : `hidden in ${use.hiddenInScenes.join(', ')}`
}

/** Where an input is used, in words: "on program, visible in Live, Intro", "hidden in every scene", "global audio". */
export function useText(use: SceneUse, scenes: string[]): string {
  if (use.global) return 'global audio (Settings → Audio), in every scene'
  if (use.usedInScenes.length === 0) return unusedText(use, scenes)
  return [
    ...(use.onProgram ? ['on program'] : []),
    `visible in ${use.usedInScenes.join(', ')}`,
    ...(use.hiddenInScenes.length
      ? [`hidden in ${use.hiddenInScenes.join(', ')}`]
      : []),
  ].join(', ')
}
