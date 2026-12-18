import type { CaptureSetup } from '../../capture/types'
import { getActiveConsole } from '../../tools/getActiveConsole'

/** The console channel the setup's mic comes in on, when it is on the connected console: never routed or muted. */
export function micChannelOf(setup: CaptureSetup): number | undefined {
  const mixer = setup.mixer
  if (setup.route !== 'mixer' || !mixer) return undefined
  if (mixer.consoleId !== getActiveConsole().console?.id) return undefined
  return mixer.channel ?? mixer.input
}
