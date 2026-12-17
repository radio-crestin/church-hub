import { getMixingStatus } from '../console/consoleConnection'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import type { SavedConsole } from '../consoles/types'
import type { MixingStatus } from '../types'

export interface ConsoleList {
  consoles: (SavedConsole & { active: boolean })[]
  status: MixingStatus
}

/**
 * The consoles this computer knows, which one is chosen, and the connection's
 * state. AI Mixing: osc_list_devices, device_list, /osc-status.
 */
export function listConsoles(): ConsoleList {
  const status = getMixingStatus()
  const chosen = status.console
  return {
    status,
    consoles: listSavedConsoles().map((saved) => ({
      ...saved,
      active:
        chosen !== null &&
        chosen.kind === saved.kind &&
        chosen.host === saved.host &&
        chosen.port === saved.port,
    })),
  }
}
