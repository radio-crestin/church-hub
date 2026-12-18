import { MixingInputError } from '../../console/mixingErrors'
import type { SavedConsole } from '../../consoles/types'
import { checkDeviceId } from '../../tools/console/checkDeviceId'
import { getActiveConsole } from '../../tools/getActiveConsole'

/** The console a mic input is on: the chosen one (`deviceId`, when given, must be it). */
export function setupConsole(deviceId: string | undefined): SavedConsole {
  checkDeviceId(deviceId)
  const chosen = getActiveConsole().console
  if (!chosen) {
    throw new MixingInputError(
      'No console is chosen: connect the one the mic is plugged into first (osc_connect_device)',
    )
  }
  return chosen
}
