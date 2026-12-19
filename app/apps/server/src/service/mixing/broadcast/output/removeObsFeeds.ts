import { OBS_FEED_NAMES } from './obsFeedNames'
import type { ObsRequester } from '../../obs/obsRequester'

/** Removes the feeds Church Hub made, when the broadcast mix no longer goes to OBS. */
export async function removeObsFeeds(obs: ObsRequester): Promise<void> {
  const { inputs } = await obs.request<{ inputs: { inputName: string }[] }>(
    'GetInputList',
  )
  for (const { inputName } of inputs) {
    if (OBS_FEED_NAMES.has(inputName)) {
      await obs.request('RemoveInput', { inputName })
    }
  }
}
