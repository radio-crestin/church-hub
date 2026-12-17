import { getMixingStatus } from '../console/consoleConnection'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { sameAddress } from '../consoles/sameAddress'
import type { SavedConsole } from '../consoles/types'
import { getSavedConsole } from '../savedConsole'
import type { ConsoleAddress, MixingStatus } from '../types'

export interface ConsoleList {
  consoles: (SavedConsole & { active: boolean })[]
  status: MixingStatus
}

/** Which saved console is the chosen one: the one connected by id, else the first at its address. */
function chosenId(
  consoles: SavedConsole[],
  chosen: ConsoleAddress | null,
): string | null {
  if (!chosen) return null
  const start = getSavedConsole()
  if (
    start?.id &&
    sameAddress(start, chosen) &&
    consoles.some((c) => c.id === start.id)
  ) {
    return start.id
  }
  return consoles.find((c) => sameAddress(c, chosen))?.id ?? null
}

/**
 * The consoles this computer knows, which one is chosen (at most one, even
 * when two share an address), and the connection's state. AI Mixing:
 * osc_list_devices, device_list, /osc-status.
 */
export function listConsoles(): ConsoleList {
  const status = getMixingStatus()
  const saved = listSavedConsoles()
  const active = chosenId(saved, status.console)
  return {
    status,
    consoles: saved.map((c) => ({ ...c, active: c.id === active })),
  }
}
