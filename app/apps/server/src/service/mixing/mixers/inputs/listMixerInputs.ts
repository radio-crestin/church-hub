import { computerInputs } from './computerInputs'
import { consoleInput } from './consoleInput'
import { syncInputMeters } from './meters/syncInputMeters'
import { isInputFailed } from './meters/watchedInputs'
import type { MixerInput } from './types'
import { listAudioDevices } from '../../audio/listAudioDevices'

/**
 * What a virtual mixer can take in now: the connected console over USB, then this computer's sound inputs.
 * `refresh`: looks again for what was plugged in since.
 */
export async function listMixerInputs(refresh = false): Promise<MixerInput[]> {
  const devices = await listAudioDevices(refresh)
  const console = await consoleInput()
  if (refresh) void syncInputMeters()
  const inputs = computerInputs(devices, console?.deviceId ?? null)
  return [...(console ? [console.input] : []), ...inputs].map((input) => {
    const id = input.device?.id ?? console?.deviceId
    return id && isInputFailed(id) ? { ...input, failed: true } : input
  })
}
