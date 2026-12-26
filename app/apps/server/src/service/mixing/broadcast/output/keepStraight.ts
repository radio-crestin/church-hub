import { addToScenes } from './addToScenes'
import { OBS_STRAIGHT } from './obsFeedNames'
import type { ObsRequester } from '../../obs/obsRequester'

/** The input Church Hub made for the sound straight from the mixer is heard in a new scene too. */
export async function keepStraight(obs: ObsRequester): Promise<void> {
  const { inputs } = await obs.request<{ inputs: { inputName: string }[] }>(
    'GetInputList',
  )
  if (inputs.some((input) => input.inputName === OBS_STRAIGHT)) {
    await addToScenes(obs, OBS_STRAIGHT)
  }
}
