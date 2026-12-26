import { mixOutput } from './mixOutput'
import { steadyLag } from './steadyLag'
import type { ObsRequester } from '../obsRequester'

/**
 * How late Church Hub's mix is in OBS by what can change from one connection to the next, in ms: the mix's own
 * latency (its inserts) and how far behind the feed OBS plays. Null while OBS doesn't play it, or that can't be told.
 */
export async function feedDelay(obs: ObsRequester): Promise<number | null> {
  const output = await mixOutput()
  const { feed, latencyMs } = output ?? {}
  if (!latencyMs || feed?.state !== 'connected' || !feed.firstSoundAtMs) {
    return null
  }
  const lagMs = await steadyLag(obs, feed.firstSoundAtMs)
  if (lagMs === null) return null
  return latencyMs.mixMs + latencyMs.queueMs + lagMs
}
