import type { HiddenItem } from './types'
import { itemsInScenes } from '../inventory/itemsInScenes'
import type { ObsRequester } from '../obsRequester'

/** Where the sources named are visible in OBS: every scene, and the groups in them. */
export async function shownItems(
  obs: ObsRequester,
  sources: ReadonlySet<string>,
): Promise<HiddenItem[]> {
  return (await itemsInScenes(obs, sources))
    .filter((item) => item.sceneItemEnabled)
    .map(({ sceneName, sceneItemId, sourceName }) => ({
      sceneName,
      sceneItemId,
      sourceName,
    }))
}
