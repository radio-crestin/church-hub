import { and, desc, eq, notInArray } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingConsoleSetups as setups } from '../../../../db/schema/mixing-console-setups'

/** How many of a room's console setups are kept: the newest, and always the last applied one (its undo). */
export const KEPT_SETUPS = 20

/** Deletes a room's console setups older than the newest KEPT_SETUPS, never its last applied one. */
export function deleteOldConsoleSetups(roomId: string): void {
  const db = getDatabase()
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
  const newest = db
    .select({ id: setups.id })
    .from(setups)
    .where(eq(setups.roomId, roomId))
    .orderBy(desc(setups.createdAt))
    .limit(KEPT_SETUPS)
    .all()
  const lastApplied = db
    .select({ id: setups.id })
    .from(setups)
    .where(and(eq(setups.roomId, roomId), eq(setups.status, 'applied')))
    .orderBy(desc(setups.createdAt))
    .limit(1)
    .all()
  db.delete(setups)
    .where(
      and(
        eq(setups.roomId, roomId),
        notInArray(setups.id, [...ids(newest), ...ids(lastApplied)]),
      ),
    )
    .run()
}
