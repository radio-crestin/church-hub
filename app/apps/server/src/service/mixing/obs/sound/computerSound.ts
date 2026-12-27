import { isLoopbackHostname } from '../../../../middleware/origins/isLoopbackHostname'
import { getOBSConfig } from '../../../livestream/obs/config'
import { COMPUTER_AUDIO_KINDS } from '../inventory/inputKinds'
import { readAudioState } from '../inventory/readAudioState'
import type { ObsRequester } from '../obsRequester'

/**
 * The input with which OBS records what this computer plays, not muted; null: none, or OBS is on another computer.
 * A virtual mixer that OBS plays, listened to here, would be in OBS twice.
 */
export async function computerSound(obs: ObsRequester): Promise<string | null> {
  const { host } = await getOBSConfig()
  if (!isLoopbackHostname(host)) return null
  const { inputs } = await obs.request<{
    inputs: { inputName: string; unversionedInputKind: string }[]
  }>('GetInputList')
  for (const { inputName, unversionedInputKind } of inputs) {
    if (!COMPUTER_AUDIO_KINDS.has(unversionedInputKind)) continue
    if ((await readAudioState(obs, inputName))?.muted === false)
      return inputName
  }
  return null
}
