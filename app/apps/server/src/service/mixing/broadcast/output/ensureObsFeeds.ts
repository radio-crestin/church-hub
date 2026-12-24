import { createObsFeed } from './createObsFeed'
import { OBS_FEED, OBS_FEED_NAMES, OLD_BACKUP_FEED } from './obsFeedNames'
import { obsFeedSettings } from './obsFeedSettings'
import { readAudioState } from '../../obs/inventory/readAudioState'
import type { ObsRequester } from '../../obs/obsRequester'
import type { ObsFeedStatus } from '../types'

interface SceneList {
  currentProgramSceneName: string
  scenes: { sceneName: string }[]
}

/** The feed's source reads this port, as a source of this version does: a settings change restarts it, so only then. */
async function pointAtFeed(obs: ObsRequester, port: number): Promise<void> {
  const wanted = obsFeedSettings(port)
  const { inputSettings } = await obs.request<{
    inputSettings: { input?: string; ffmpeg_options?: string }
  }>('GetInputSettings', { inputName: OBS_FEED })
  if (
    inputSettings.input === wanted.input &&
    inputSettings.ffmpeg_options === wanted.ffmpeg_options
  )
    return
  await obs.request('SetInputSettings', {
    inputName: OBS_FEED,
    inputSettings: wanted,
  })
}

/**
 * Makes sure OBS plays the broadcast mix: its feed exists, reads this computer's port, and sits in every scene (OBS
 * plays a source's sound only while its scene is on program). Unmuted audio that isn't ours is reported, never muted.
 */
export async function ensureObsFeeds(
  obs: ObsRequester,
  port: number,
): Promise<ObsFeedStatus> {
  const [{ inputs }, scenes] = await Promise.all([
    obs.request<{ inputs: { inputName: string }[] }>('GetInputList'),
    obs.request<SceneList>('GetSceneList'),
  ])
  const existing = new Set(inputs.map((input) => input.inputName))
  if (existing.has(OLD_BACKUP_FEED)) {
    await obs.request('RemoveInput', { inputName: OLD_BACKUP_FEED })
  }
  if (existing.has(OBS_FEED)) await pointAtFeed(obs, port)
  else await createObsFeed(obs, scenes.currentProgramSceneName, port)
  for (const { sceneName } of scenes.scenes) {
    const { sceneItems } = await obs.request<{
      sceneItems: { sourceName: string }[]
    }>('GetSceneItemList', { sceneName })
    if (sceneItems.some((item) => item.sourceName === OBS_FEED)) continue
    await obs.request('CreateSceneItem', { sceneName, sourceName: OBS_FEED })
  }
  const others = [...existing].filter((name) => !OBS_FEED_NAMES.has(name))
  const audio = await Promise.all(
    [OBS_FEED, ...others].map(async (name) => ({
      name,
      state: await readAudioState(obs, name),
    })),
  )
  return {
    inputs: [
      { name: OBS_FEED, exists: true, muted: audio[0]?.state?.muted ?? false },
    ],
    otherAudio: audio
      .slice(1)
      .filter(({ state }) => state && !state.muted)
      .map(({ name }) => name),
  }
}
