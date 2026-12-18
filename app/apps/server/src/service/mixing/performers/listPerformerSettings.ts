import { desc, eq } from 'drizzle-orm'

import type { ChannelSettings } from './types'
import { getDatabase } from '../../../db'
import { mixingPerformerSettings as settings } from '../../../db/schema/mixing-performers'

/** A performer's saved channel settings, newest first. */
export function listPerformerSettings(performerId: string): ChannelSettings[] {
  return getDatabase()
    .select()
    .from(settings)
    .where(eq(settings.performerId, performerId))
    .orderBy(desc(settings.savedAt))
    .all()
    .map((row) => ({
      id: row.id,
      channel: row.channel,
      roomId: row.roomId,
      song:
        row.bandId && row.bandSongId ? `${row.bandId}/${row.bandSongId}` : null,
      summary: JSON.parse(row.summary),
      lines: JSON.parse(row.lines),
      why: row.why,
      savedAt: row.savedAt.getTime(),
    }))
}
