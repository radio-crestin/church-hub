import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingStages } from '../../../db/schema/mixing-stage'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a room's stage (its mics, sources, who stands where): the room is gone. */
export function deleteStage(roomId: string): void {
  getDatabase()
    .delete(mixingStages)
    .where(eq(mixingStages.roomId, roomId))
    .run()
  emitMixingEvent({ type: 'stage' })
}
