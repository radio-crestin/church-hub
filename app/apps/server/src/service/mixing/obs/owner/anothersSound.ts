import { isOwnSound } from './isOwnSound'
import {
  OBS_FEED_NAMES,
  OBS_STRAIGHT,
} from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'

/**
 * Whether another Church Hub made a sound in this OBS, or one this one can't
 * tell to be its own. Then OBS's sound is that one's to set: this one changes
 * none of it, neither by itself nor when asked.
 */
export async function anothersSound(obs: ObsRequester): Promise<boolean> {
  const { inputs } = await obs.request<{ inputs?: { inputName: string }[] }>(
    'GetInputList',
  )
  for (const { inputName } of inputs ?? []) {
    if (!OBS_FEED_NAMES.has(inputName) && inputName !== OBS_STRAIGHT) continue
    if (!(await isOwnSound(obs, inputName))) return true
  }
  return false
}
