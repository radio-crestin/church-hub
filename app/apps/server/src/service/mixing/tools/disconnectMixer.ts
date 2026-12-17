import { disconnectConsole } from '../console/consoleConnection'
import { forgetConsole } from '../savedConsole'
import type { MixingStatus } from '../types'

/**
 * Closes the console's connection; it stays saved, and isn't connected at
 * start until chosen again. AI Mixing: osc_disconnect_device, /osc-disconnect.
 */
export function disconnectMixer(): Promise<MixingStatus> {
  forgetConsole()
  return disconnectConsole()
}
