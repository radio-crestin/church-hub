import { listPendingRestores } from './listPendingRestores'
import type { RoutingRestore } from './types'

/** The routing waiting to be put back on this console, or null. */
export function pendingRestore(consoleId: string): RoutingRestore | null {
  return listPendingRestores(consoleId)[0] ?? null
}
