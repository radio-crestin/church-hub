import { and, eq, inArray, isNull } from 'drizzle-orm'

import { listPerformerSettings } from './listPerformerSettings'
import { getDatabase } from '../../../db'
import { mixingPerformerSettings as settings } from '../../../db/schema/mixing-performers'

/** How many saved channel settings a performer keeps. */
export const SETTINGS_KEPT = 12

/**
 * Saves a performer's channel settings: one per channel and song (the new
 * one replaces the old), the newest SETTINGS_KEPT kept.
 */
export function upsertPerformerSettings(
  row: typeof settings.$inferInsert,
): void {
  const db = getDatabase()
  db.transaction((tx) => {
    tx.delete(settings)
      .where(
        and(
          eq(settings.performerId, row.performerId),
          eq(settings.channel, row.channel),
          row.bandSongId
            ? eq(settings.bandSongId, row.bandSongId)
            : isNull(settings.bandSongId),
          row.bandId
            ? eq(settings.bandId, row.bandId)
            : isNull(settings.bandId),
        ),
      )
      .run()
    tx.insert(settings).values(row).run()
  })
  const old = listPerformerSettings(row.performerId)
    .slice(SETTINGS_KEPT)
    .map((s) => s.id)
  if (old.length) db.delete(settings).where(inArray(settings.id, old)).run()
}
