import { consoleFacts } from './consoleFacts'
import { consoleLayout } from './consoleLayout'
import type { MemorySource } from './types'
import { virtualMemorySource } from './virtualMemorySource'
import { MixingInputError } from '../console/mixingErrors'
import { findSavedConsole } from '../consoles/findSavedConsole'
import { VIRTUAL_MIXER_ID } from '../mixers/types'
import { getActiveConsole } from '../tools/getActiveConsole'

/** A console's memory (by its saved id; the chosen console by default), or the broadcast mix's (`virtual`); its summary follows the saved and live data. */
export function deviceMemorySource(deviceId?: string): MemorySource {
  if (deviceId === VIRTUAL_MIXER_ID) return virtualMemorySource()
  const id = deviceId ?? getActiveConsole().console?.id
  if (!id) {
    throw new MixingInputError(
      "No console is chosen: pass deviceId, a saved console's id (osc_list_devices)",
    )
  }
  const saved = findSavedConsole(id)
  return {
    target: { scope: 'device', key: saved.id },
    title: `Device memory: ${saved.name}`,
    what: `what has been learned about this console (${saved.name}): the unit, its quirks, its setup and layout, kept across sessions.`,
    when: 'at the start of every session on this console (device_memory_get), and at the end to add what you learned (device_memory_add_observation).',
    getTool: `device_memory_get (deviceId "${saved.id}")`,
    label: `memory of the console "${saved.name}"`,
    sections: () => [
      { heading: 'The mixer', body: consoleFacts(findSavedConsole(saved.id)) },
      { heading: 'Layout', body: consoleLayout(saved.id) },
    ],
  }
}
