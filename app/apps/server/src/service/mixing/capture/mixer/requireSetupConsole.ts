import { connectedSession } from '../../console/consoleConnection'
import { MixingInputError } from '../../console/mixingErrors'
import { getActiveConsole } from '../../tools/getActiveConsole'
import type { CaptureMixerInput } from '../types'

/** The setup's console must be the connected one: nothing is written to another. */
export function requireSetupConsole(mixer: CaptureMixerInput): void {
  connectedSession()
  const chosen = getActiveConsole().console
  if (chosen?.id !== mixer.consoleId) {
    throw new MixingInputError(
      `The mic is on console "${mixer.consoleId}", and ${chosen ? `"${chosen.id}"` : 'another one'} is connected: connect it first (osc_connect_device)`,
    )
  }
}
