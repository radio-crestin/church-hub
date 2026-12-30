import { addToScenes } from './addToScenes'
import { createObsFeed } from './createObsFeed'
import { OBS_FEED, OBS_FEED_NAMES, OLD_BACKUP_FEED } from './obsFeedNames'
import { obsFeedSettings } from './obsFeedSettings'
import { ObsRequestError } from '../../../livestream/obs/ObsRequestError'
import { ifInObs } from '../../obs/inventory/ifInObs'
import { readAudioState } from '../../obs/inventory/readAudioState'
import { removeInput } from '../../obs/inventory/removeInput'
import type { ObsRequester } from '../../obs/obsRequester'
import type { ObsFeedStatus } from '../types'

/** The feed's source reads this port, as a source of this version does: a settings change restarts it, so only then. */
async function pointAtFeed(obs: ObsRequester, port: number): Promise<void> {
  const wanted = obsFeedSettings(port)
  const { inputSettings } = await obs.request<{
    inputSettings: Partial<typeof wanted>
  }>('GetInputSettings', { inputName: OBS_FEED })
  if (
    inputSettings.input === wanted.input &&
    inputSettings.ffmpeg_options === wanted.ffmpeg_options &&
    inputSettings.church_hub === wanted.church_hub
  )
    return
  await obs.request('SetInputSettings', {
    inputName: OBS_FEED,
    inputSettings: wanted,
  })
}

/** Someone removed the feed in OBS, which still holds it in the scenes that aren't on screen: it goes in none any more. */
const isRemoved = (error: unknown) =>
  error instanceof ObsRequestError && error.requestType === 'CreateSceneItem'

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
    obs.request<{ currentProgramSceneName: string }>('GetSceneList'),
  ])
  const existing = new Set(inputs.map((input) => input.inputName))
  if (existing.has(OLD_BACKUP_FEED)) {
    await removeInput(obs, OLD_BACKUP_FEED)
  }
  const kept =
    existing.has(OBS_FEED) &&
    (await ifInObs(pointAtFeed(obs, port).then(() => true)))
  const create = () => createObsFeed(obs, scenes.currentProgramSceneName, port)
  if (!kept) await create()
  try {
    await addToScenes(obs, OBS_FEED)
  } catch (error) {
    if (!isRemoved(error)) throw error
    await removeInput(obs, OBS_FEED)
    await create()
    await addToScenes(obs, OBS_FEED)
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
