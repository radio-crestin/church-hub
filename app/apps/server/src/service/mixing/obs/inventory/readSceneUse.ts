import type { ObsRequester } from '../obsRequester'
import { SYNC_SCENE } from '../sync/syncScene'
import type { SceneUse } from '../types'

interface SceneItemEntry {
  sourceName: string
  sceneItemEnabled: boolean
  isGroup?: boolean | null
}

/**
 * Which inputs each scene shows, following groups and nested scenes: an
 * input is visible in a scene when its item and every group or scene around
 * it is; on program when visible in the program scene. The test's own scene
 * is left out.
 */
export async function readSceneUse(
  obs: ObsRequester,
  scenes: string[],
  programScene: string,
): Promise<Map<string, SceneUse>> {
  const items = new Map<string, SceneItemEntry[]>()
  const read = async (names: string[], requestType: string) => {
    const lists = await Promise.all(
      names.map((sceneName) =>
        obs.request<{ sceneItems: SceneItemEntry[] }>(requestType, {
          sceneName,
        }),
      ),
    )
    names.forEach((name, i) => items.set(name, lists[i]?.sceneItems ?? []))
  }
  const own = scenes.filter((s) => s !== SYNC_SCENE)
  await read(own, 'GetSceneItemList')
  // Groups aren't in the scene list; OBS doesn't put a group in a group.
  const groups = [...items.values()]
    .flat()
    .filter((i) => i.isGroup)
    .map((i) => i.sourceName)
  await read([...new Set(groups)], 'GetGroupSceneItemList')

  const uses = new Map<string, SceneUse>()
  for (const scene of own) {
    const shown = new Map<string, boolean>()
    const walk = (container: string, visible: boolean, path: string[]) => {
      for (const item of items.get(container) ?? []) {
        const itemVisible = visible && item.sceneItemEnabled
        if (items.has(item.sourceName)) {
          if (!path.includes(item.sourceName)) {
            walk(item.sourceName, itemVisible, [...path, item.sourceName])
          }
        } else {
          shown.set(
            item.sourceName,
            Boolean(shown.get(item.sourceName)) || itemVisible,
          )
        }
      }
    }
    walk(scene, true, [scene])
    for (const [name, visible] of shown) {
      let use = uses.get(name)
      if (!use) {
        use = { usedInScenes: [], hiddenInScenes: [], onProgram: false }
        uses.set(name, use)
      }
      ;(visible ? use.usedInScenes : use.hiddenInScenes).push(scene)
      if (visible && scene === programScene) use.onProgram = true
    }
  }
  return uses
}
