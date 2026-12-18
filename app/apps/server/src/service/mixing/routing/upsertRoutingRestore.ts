import type { RoutingRestore } from './types'
import { getDatabase } from '../../../db'
import { mixingRoutingRestores } from '../../../db/schema/mixing-recordings'

/** Saves a console's restore point, new or changed. */
export function upsertRoutingRestore(
  restore: Omit<RoutingRestore, 'fromEarlierRun'>,
): void {
  const values = {
    label: restore.label,
    before: restore.before,
    owner: restore.owner,
    recordingId: restore.recordingId,
    createdAt: new Date(restore.createdAt),
  }
  getDatabase()
    .insert(mixingRoutingRestores)
    .values({ ...values, consoleId: restore.consoleId })
    .onConflictDoUpdate({
      target: mixingRoutingRestores.consoleId,
      set: values,
    })
    .run()
}
