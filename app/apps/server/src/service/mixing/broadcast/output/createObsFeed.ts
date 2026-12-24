import { OBS_FEED } from './obsFeedNames'
import { obsFeedSettings } from './obsFeedSettings'
import type { ObsRequester } from '../../obs/obsRequester'

/** Creates the feed's Media Source in `sceneName`. */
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
}
