import type { ObsRequester } from '../obsRequester'

interface SceneItem {
  sourceName: string
  sceneItemId: number
  sceneItemEnabled: boolean
  isGroup?: boolean | null
}

/** Where the sources named sit in OBS, shown or hidden: every scene, and the groups in them. */
export async function itemsInScenes(
  obs: ObsRequester,
  sources: ReadonlySet<string>,
): Promise<(SceneItem & { sceneName: string })[]> {
  const itemsOf = async (request: string, sceneName: string) => {
    const { sceneItems } = await obs.request<{ sceneItems: SceneItem[] }>(
      request,
      { sceneName },
    )
    return sceneItems.map((item) => ({ ...item, sceneName }))
  }
  const { scenes } = await obs.request<{ scenes: { sceneName: string }[] }>(
    'GetSceneList',
  )
  const inScenes = await Promise.all(
    scenes.map((scene) => itemsOf('GetSceneItemList', scene.sceneName)),
  )
  const groups = new Set(
    inScenes
      .flat()
      .filter((item) => item.isGroup)
      .map((item) => item.sourceName),
  )
  const inGroups = await Promise.all(
    [...groups].map((name) => itemsOf('GetGroupSceneItemList', name)),
  )
  return [...inScenes, ...inGroups]
    .flat()
    .filter((item) => sources.has(item.sourceName))
}
