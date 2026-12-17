import { connectConsole } from '../console/consoleConnection'
import { findSavedConsole } from '../consoles/findSavedConsole'
import { rememberConsole } from '../consoles/rememberConsole'
import { saveConsole } from '../savedConsole'
import type { ConsoleAddress, MixingStatus } from '../types'

/**
 * Connects a saved console (by id) or one at an address (saved now, named
 * `name`), and connects it again at every start. AI Mixing:
 * osc_connect_device, /osc-connect.
 */
export function connectMixer(
  input: { id: string } | (ConsoleAddress & { name?: string }),
): Promise<MixingStatus> {
  const saved =
    'id' in input
      ? findSavedConsole(input.id)
      : rememberConsole(input, input.name)
  const address: ConsoleAddress = {
    kind: saved.kind,
    host: saved.host,
    port: saved.port,
  }
  saveConsole(address, saved.id)
  return connectConsole(address)
}
