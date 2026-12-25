import { aiMixingSources } from './aiMixingSources'
import { liveSounds } from './liveSounds'
import { readObsSound } from './store/readObsSound'
import type { ObsSoundSource } from './types'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'

/** Whose sound OBS plays now: what was chosen, else what it plays by itself; null: none of them. */
export async function obsSoundSource(
  obs: ObsRequester,
): Promise<ObsSoundSource | null> {
  const { source } = readObsSound()
  if (source) return source
  const { config, live } = readBroadcast()
  if (live.enabled && config.output.target === 'obs') return 'church-hub'
  if ((await aiMixingSources(obs)).length > 0) return 'ai-mixing'
  const heard = await liveSounds(obs, await readInventory(obs))
  return heard.some(({ mixer }) => mixer) ? 'mixer' : null
}
