import { computerInputs } from './computerInputs'
import { consoleInput } from './consoleInput'
import type { MixerInput } from './types'
import { listAudioDevices } from '../../audio/listAudioDevices'

/**
 * What a virtual mixer can take in now: the connected console over USB, then this computer's sound inputs.
 * `refresh`: looks again for what was plugged in since.
 */
export async function listMixerInputs(refresh = false): Promise<MixerInput[]> {
  const devices = await listAudioDevices(refresh)
  const console = await consoleInput()
  return [
    ...(console ? [console.input] : []),
    ...computerInputs(devices, console?.deviceId ?? null),
  ]
}
