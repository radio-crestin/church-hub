import { mixingRequest } from './mixingRequest'
import type { MixingStatus } from '../types'

/** Connects to a saved console (and disconnects the one before). */
export function connectSavedConsole(id: string): Promise<MixingStatus> {
  return mixingRequest<MixingStatus>(
    `consoles/${encodeURIComponent(id)}/connect`,
    {},
  )
}
