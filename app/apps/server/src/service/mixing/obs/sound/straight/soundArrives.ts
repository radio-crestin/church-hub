import { obsConnection } from '../../../../livestream/obs/websocket-client'
import type { ObsRequester } from '../../obsRequester'

const WITHIN_MS = 5_000

/** OBS's levels, every 50 ms: an input's channels are listed once sound came in, silence too. */
interface Levels {
  inputs: { inputName: string; inputLevelsMul: number[][] }[]
}

/** Whether OBS gets sound (or silence) from an input that is in the scene on program: its device opened. */
export async function soundArrives(
  obs: ObsRequester,
  inputName: string,
): Promise<boolean> {
  obsConnection.sendLevels(true)
  try {
    await obs.waitForEvent<Levels>(
      'InputVolumeMeters',
      ({ inputs }) =>
        inputs.some(
          (i) => i.inputName === inputName && i.inputLevelsMul.length > 0,
        ),
      WITHIN_MS,
    )
    return true
  } catch {
    return false
  } finally {
    obsConnection.sendLevels(false)
  }
}
