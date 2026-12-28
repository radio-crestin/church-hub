import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { readAudioState } from '../inventory/readAudioState'
import type { ObsRequester } from '../obsRequester'

/** This is Church Hub's mix, and OBS has it not: OBS takes its sound straight from the mixer now. */
export const mixIsAway = async (
  obs: ObsRequester,
  inputName: string,
): Promise<boolean> =>
  inputName === OBS_FEED && (await readAudioState(obs, inputName)) === null
