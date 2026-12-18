import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingPerformerSettings as settings } from '../../../db/schema/mixing-performers'

export type PerformerSettingsRow = typeof settings.$inferSelect

/**
 * Deletes the channel settings saved for a band's song (`bandSongId`), or for
 * every song of the band, and returns them so an Undo can put them back.
 */
export function takeBandSettings(
  bandId: string,
  bandSongId?: string,
): PerformerSettingsRow[] {
  return getDatabase()
    .delete(settings)
    .where(
      and(
        eq(settings.bandId, bandId),
        bandSongId === undefined
          ? undefined
          : eq(settings.bandSongId, bandSongId),
      ),
    )
    .returning()
    .all()
}
