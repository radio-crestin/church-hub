import { liveSounds } from './liveSounds'
import { ownSource } from './ownSource'
import { readObsSound } from './store/readObsSound'
import type { ObsSoundSource } from './types'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'

/** Whose sound OBS plays now: what was chosen, else what it plays by itself; null: neither, or a sound of its own. */
export async function obsSoundSource(
  obs: ObsRequester,
): Promise<ObsSoundSource | null> {
  const { source } = readObsSound()
  if (source) return source
  const { config, live } = readBroadcast()
  if (live.enabled && config.output.target === 'obs') return 'church-hub'
  if (await ownSource(obs)) return null
  const heard = await liveSounds(obs, await readInventory(obs))
  return heard.some(({ mixer }) => mixer) ? 'mixer' : null
}
