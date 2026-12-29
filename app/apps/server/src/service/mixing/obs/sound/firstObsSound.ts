import { aiMixingSources } from './aiMixingSources'
import { applyObsSound } from './applyObsSound'
import { liveSounds } from './liveSounds'
import { whyNotMix } from './routes/whyNotMix'
import { readObsSound } from './store/readObsSound'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { systemWriter } from '../../recordings/recorder/systemWriter'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'

/** Whether nobody set this OBS up yet: nothing is in any of its scenes, and it plays no mixer. */
async function isNew(obs: ObsRequester): Promise<boolean> {
  if ((await aiMixingSources(obs)).length > 0) return false
  const inventory = await readInventory(obs)
  const { cameras, audioInputs, otherVideo } = inventory
  const placed = [...cameras, ...audioInputs, ...otherVideo].some(
    (use) => use.usedInScenes.length > 0 || use.hiddenInScenes.length > 0,
  )
  if (placed) return false
  return !(await liveSounds(obs, inventory)).some(({ mixer }) => mixer)
}

/** The OBS connected now was looked at: one already in use keeps its sound until someone chooses. */
let looked = false

export function newObsConnection(): void {
  looked = false
}

/**
 * An OBS nobody set up yet gets Church Hub's sound by itself, once the mix has some. Not where someone is asked, or
 * chose: "Use in OBS" waits for its answer, and an OBS put back stays so.
 */
export async function firstObsSound(obs: ObsRequester): Promise<void> {
  const { source, before, chosen } = readObsSound()
  if (looked || source || before || chosen) return
  if (serviceLiveNow() || whyNotMix()) return
  if (readBroadcast().config.output.target === 'obs') return
  looked = true
  if (await isNew(obs)) {
    await applyObsSound('church-hub', systemWriter('OBS sound'))
  }
}
