import { listPendingRestores } from './listPendingRestores'
import type { RestoreOwner } from './types'

/**
 * Who has routing on this console still to put back (a recording, the playback), or null: another feature that
 * writes the same addresses (Rooms, CH-294) refuses while one is pending, so a restore never undoes its work.
 */
export function pendingRestoreOwner(
  consoleId: string,
): (RestoreOwner & { label: string }) | null {
  const point = listPendingRestores(consoleId)[0]
  return point
    ? { kind: point.owner, id: point.ownerId, label: point.label }
    : null
}
