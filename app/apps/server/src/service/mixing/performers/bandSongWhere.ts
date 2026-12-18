import { and, eq } from 'drizzle-orm'

import { mixingBandSongs } from '../../../db/schema/mixing-performers'

/** The row of one band's song. */
export const bandSongWhere = (bandId: string, id: string) =>
  and(eq(mixingBandSongs.bandId, bandId), eq(mixingBandSongs.id, id))
