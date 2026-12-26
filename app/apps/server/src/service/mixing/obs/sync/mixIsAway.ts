import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'

/** This is Church Hub's mix, and OBS has it not: OBS takes its sound straight from the mixer now. */
export async function mixIsAway(
  obs: ObsRequester,
  inputName: string,
): Promise<boolean> {
  if (inputName !== OBS_FEED) return false
  const { inputs } = await obs.request<{ inputs: { inputName: string }[] }>(
    'GetInputList',
  )
  return !inputs.some((input) => input.inputName === inputName)
}
