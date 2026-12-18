import { asc, eq } from 'drizzle-orm'

import { toBandSong } from './toBandSong'
import type { BandSong } from './types'
import { getDatabase } from '../../../db'
import { mixingBandSongs } from '../../../db/schema/mixing-performers'

/** A band's songs, in the order they were added. */
export function listBandSongs(bandId: string): BandSong[] {
  return getDatabase()
    .select()
    .from(mixingBandSongs)
    .where(eq(mixingBandSongs.bandId, bandId))
    .orderBy(asc(mixingBandSongs.createdAt))
    .all()
    .map(toBandSong)
}
