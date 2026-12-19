// Church Hub's own: the practice mixer's scenes in memory (a browser has no files).
import type { SceneStores } from './scene-store.js'

/** Each scene kept for as long as these stores live: the page's, in a browser. */
export function memorySceneStores(): SceneStores {
  const scenes = new Map<string, string[]>()
  let writes = 0
  return (name) => ({
    read: () => scenes.get(name)?.slice() ?? null,
    write: (lines) => {
      scenes.set(name, [...lines])
      writes += 1
    },
    stamp: () => String(writes),
  })
}
