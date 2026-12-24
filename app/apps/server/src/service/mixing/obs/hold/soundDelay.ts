import { cardSlip } from './cardSlip'
import { feedDelay } from './feedDelay'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'

/**
 * How late the mixer's sound is in this OBS input by what changes while nobody touches it, in ms; its sync offset
 * goes down by as much as this goes up. Null when it isn't known now.
 */
export async function soundDelay(
  obs: ObsRequester,
  inputName: string,
): Promise<number | null> {
  return inputName === OBS_FEED ? feedDelay(obs) : cardSlip()
}
