import { obsMark } from './obsMark'
import { OBS_STRAIGHT } from '../../broadcast/output/obsFeedNames'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { readSettings } from '../inventory/readSettings'
import type { ObsRequester } from '../obsRequester'

/**
 * This Church Hub's own input made up to v0.1.122 gets its mark. Not during a
 * service: OBS may open the sound card again when settings change.
 */
export async function markStraight(obs: ObsRequester): Promise<void> {
  if (serviceLiveNow()) return
  if ((await readSettings(obs, OBS_STRAIGHT)).church_hub) return
  await obs.request('SetInputSettings', {
    inputName: OBS_STRAIGHT,
    inputSettings: obsMark(),
  })
}
