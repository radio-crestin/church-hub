import { eq } from 'drizzle-orm'

import type { Stage } from './types'
import { getDatabase } from '../../../db'
import { mixingStages } from '../../../db/schema/mixing-stage'

/** A room's stage; an empty one before anything was put on it. */
export function readStage(roomId: string): Stage {
  const row = getDatabase()
    .select()
    .from(mixingStages)
    .where(eq(mixingStages.roomId, roomId))
    .get()
  if (!row)
    return {
      roomId,
      mics: [],
      sources: [],
      performers: [],
      singerChanges: [],
      updatedAt: null,
    }
  return {
    roomId,
    mics: JSON.parse(row.mics),
    sources: JSON.parse(row.sources),
    performers: JSON.parse(row.performers),
    singerChanges: JSON.parse(row.singerChanges),
    updatedAt: row.updatedAt.getTime(),
  }
}
