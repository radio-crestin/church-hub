import { mixingRequest } from './mixingRequest'
import type { MixingStatus, SavedConsole } from '../types'

export interface SavedConsoleList {
  consoles: SavedConsole[]
  status: MixingStatus
}

/** The consoles this computer knows, which one is chosen, and the connection's state. */
export function fetchSavedConsoles(): Promise<SavedConsoleList> {
  return mixingRequest<SavedConsoleList>('consoles')
}
