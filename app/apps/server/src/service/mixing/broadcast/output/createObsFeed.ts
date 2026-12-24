import { OBS_FEED } from './obsFeedNames'
import { obsFeedSettings } from './obsFeedSettings'
import type { ObsRequester } from '../../obs/obsRequester'
import { syncState } from '../../obs/run/syncState'
import { setAudioOffset } from '../../obs/sync/setAudioOffset'

/** Creates the feed's Media Source in `sceneName`, with the sync offset it had when it was last in OBS. */
export async function createObsFeed(
  obs: ObsRequester,
  sceneName: string,
  port: number,
): Promise<void> {
  await obs.request('CreateInput', {
    sceneName,
    inputName: OBS_FEED,
    inputKind: 'ffmpeg_source',
    inputSettings: obsFeedSettings(port),
  })
  const held = syncState().sounds?.find(({ name }) => name === OBS_FEED)
  if (held) await setAudioOffset(obs, OBS_FEED, held.setMs)
}
