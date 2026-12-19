import type { RoutingRestore } from './types'
import { getDatabase } from '../../../db'
import { mixingRoutingRestores } from '../../../db/schema/mixing-recordings'

/** Saves an owner's restore point on a console, new or changed. */
export function upsertRoutingRestore(
  restore: Omit<RoutingRestore, 'fromEarlierRun' | 'holder' | 'running'>,
): void {
  const values = {
    label: restore.label,
    before: restore.before,
    recordingId: restore.recordingId,
    createdAt: new Date(restore.createdAt),
  }
  getDatabase()
    .insert(mixingRoutingRestores)
    .values({
      ...values,
      consoleId: restore.consoleId,
      owner: restore.owner,
      ownerId: restore.ownerId,
    })
    .onConflictDoUpdate({
      target: [
        mixingRoutingRestores.consoleId,
        mixingRoutingRestores.owner,
        mixingRoutingRestores.ownerId,
      ],
      set: values,
    })
    .run()
}
