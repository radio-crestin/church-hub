import { mixingRequest } from './mixingRequest'
import type { ConsoleKind, MixingStatus } from '../types'

/** Remembers the console on this computer and connects to it. */
export function connectConsole(address: {
  kind: ConsoleKind
  host?: string
  port?: number
}): Promise<MixingStatus> {
  return mixingRequest<MixingStatus>('connect', address)
}
