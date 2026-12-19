import { createObsFeed } from './createObsFeed'
import { OBS_FEED_NAMES, OBS_FEEDS } from './obsFeedNames'
import { srtCallerUrl } from './srtCallerUrl'
import { readAudioState } from '../../obs/inventory/readAudioState'
import type { ObsRequester } from '../../obs/obsRequester'
import type { ObsFeedStatus } from '../types'

interface SceneList {
  currentProgramSceneName: string
  scenes: { sceneName: string }[]
}

/**
 * Makes sure OBS plays the broadcast mix: both feeds exist, read this computer's port, and sit in every scene (OBS
 * plays a source's sound only while its scene is on program). Unmuted audio that isn't ours is reported, never muted.
 */
export async function ensureObsFeeds(
  obs: ObsRequester,
  port: number,
  failedOver: boolean,
): Promise<ObsFeedStatus> {
  const [{ inputs }, scenes] = await Promise.all([
    obs.request<{ inputs: { inputName: string }[] }>('GetInputList'),
    obs.request<SceneList>('GetSceneList'),
  ])
  const existing = new Set(inputs.map((input) => input.inputName))
  for (const feed of OBS_FEEDS) {
    const feedPort = port + feed.offset
    if (!existing.has(feed.name)) {
      await createObsFeed(
        obs,
        scenes.currentProgramSceneName,
        feed.name,
        feedPort,
        feed.id === 'backup',
      )
      continue
    }
    // Only when the port moved: a settings change restarts the source.
    const { inputSettings } = await obs.request<{
      inputSettings: { input?: string }
    }>('GetInputSettings', { inputName: feed.name })
    if (inputSettings.input === srtCallerUrl(feedPort)) continue
    await obs.request('SetInputSettings', {
      inputName: feed.name,
      inputSettings: { input: srtCallerUrl(feedPort) },
    })
  }
  for (const { sceneName } of scenes.scenes) {
    const { sceneItems } = await obs.request<{
      sceneItems: { sourceName: string }[]
    }>('GetSceneItemList', { sceneName })
    const present = new Set(sceneItems.map((item) => item.sourceName))
    for (const feed of OBS_FEEDS) {
      if (present.has(feed.name)) continue
      await obs.request('CreateSceneItem', {
        sceneName,
        sourceName: feed.name,
      })
    }
  }
  const others = inputs.filter((input) => !OBS_FEED_NAMES.has(input.inputName))
  const audio = await Promise.all(
    [
      ...others.map((input) => input.inputName),
      ...OBS_FEEDS.map((f) => f.name),
    ].map(async (name) => ({ name, state: await readAudioState(obs, name) })),
  )
  const muted = new Map(audio.map(({ name, state }) => [name, state?.muted]))
  return {
    inputs: OBS_FEEDS.map((feed) => ({
      name: feed.name,
      exists: true,
      muted: muted.get(feed.name) ?? false,
    })),
    failedOver,
    otherAudio: audio
      .filter(
        ({ name, state }) => !OBS_FEED_NAMES.has(name) && state && !state.muted,
      )
      .map(({ name }) => name),
  }
}
