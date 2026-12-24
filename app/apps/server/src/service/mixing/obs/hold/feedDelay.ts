import { mixOutput } from './mixOutput'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'

const LOOKS = 5
const APART_MS = 60

/** How far OBS is behind the feed: the sound that reached it `at` against where OBS says it plays, in ms. */
async function lag(obs: ObsRequester, firstSoundAtMs: number): Promise<number> {
  const asked = Date.now()
  const { mediaCursor } = await obs.request<{ mediaCursor?: number | null }>(
    'GetMediaInputStatus',
    { inputName: OBS_FEED },
  )
  const at = (asked + Date.now()) / 2
  return mediaCursor ? at - firstSoundAtMs - mediaCursor : Number.NaN
}

/**
 * How late Church Hub's mix is in OBS by what can change from one connection to the next, in ms: the mix's own
 * latency (its inserts) and how far behind the feed OBS plays. Null while OBS doesn't play it.
 */
export async function feedDelay(obs: ObsRequester): Promise<number | null> {
  const output = await mixOutput()
  const { feed, latencyMs } = output ?? {}
  if (!latencyMs || feed?.state !== 'connected' || !feed.firstSoundAtMs) {
    return null
  }
  const lags: number[] = []
  for (let look = 0; look < LOOKS; look++) {
    lags.push(await lag(obs, feed.firstSoundAtMs))
    await Bun.sleep(APART_MS)
  }
  const middle = lags.sort((a, b) => a - b)[LOOKS >> 1] ?? Number.NaN
  if (Number.isNaN(middle)) return null
  return latencyMs.mixMs + latencyMs.queueMs + middle
}
