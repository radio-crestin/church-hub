import { cardSlip } from './cardSlip'
import { feedDelay } from './feedDelay'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'

/**
 * How late the mixer's sound is in this OBS input by what changes while nobody touches it, in ms; its sync offset
 * goes down by as much as this goes up. Null when it isn't known now. `at`: how late it was then, where its clock says.
 */
export async function soundDelay(
  obs: ObsRequester,
  inputName: string,
  at?: number,
): Promise<number | null> {
  return inputName === OBS_FEED ? feedDelay(obs) : cardSlip(inputName, at)
}
