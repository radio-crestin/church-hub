import type { ObsRequester } from '../../obs/obsRequester'

/** Puts a sound of Church Hub's in every OBS scene without it: OBS plays an input only while its scene is on program. */
export async function addToScenes(
  obs: ObsRequester,
  sourceName: string,
): Promise<void> {
  const { scenes } = await obs.request<{ scenes: { sceneName: string }[] }>(
    'GetSceneList',
  )
  for (const { sceneName } of scenes) {
    const { sceneItems } = await obs.request<{
      sceneItems: { sourceName: string }[]
    }>('GetSceneItemList', { sceneName })
    if (sceneItems.some((item) => item.sourceName === sourceName)) continue
    await obs.request('CreateSceneItem', { sceneName, sourceName })
  }
}
