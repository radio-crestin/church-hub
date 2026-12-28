import { ifInObs } from './ifInObs'
import { itemsInScenes } from './itemsInScenes'
import type { ObsRequester } from '../obsRequester'

/** OBS lets go of a removed input within a frame or two. */
const GONE_WITHIN_MS = 2000
const LOOK_EVERY_MS = 50

/**
 * Takes an input out of OBS for good, and waits until OBS no longer knows it. Out of every scene first: an input
 * that is only removed stays in each scene that isn't on screen until that one is shown, and until then OBS neither
 * makes it anew nor takes it into another scene.
 */
export async function removeInput(
  obs: ObsRequester,
  inputName: string,
): Promise<void> {
  const items = await itemsInScenes(obs, new Set([inputName]))
  await Promise.all(
    items.map(({ sceneName, sceneItemId }) =>
      ifInObs(obs.request('RemoveSceneItem', { sceneName, sceneItemId })),
    ),
  )
  await ifInObs(obs.request('RemoveInput', { inputName }))
  const until = Date.now() + GONE_WITHIN_MS
  while (
    Date.now() < until &&
    (await ifInObs(obs.request('GetInputSettings', { inputName }))) !== null
  ) {
    await Bun.sleep(LOOK_EVERY_MS)
  }
}
