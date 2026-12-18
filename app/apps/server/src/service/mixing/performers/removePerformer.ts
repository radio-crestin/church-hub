import { eq } from 'drizzle-orm'

import { requirePerformer } from './requirePerformer'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  mixingPerformerSettings,
  mixingPerformers,
} from '../../../db/schema/mixing-performers'
import { requireRoom } from '../memory'
import { emitMixingEvent } from '../mixingEvents'
import { forgetPerformerNotes } from '../notes/forgetPerformerNotes'
import { readStage, unlinkStagePerformer } from '../stage'

/** Removes a performer for good: off the stage, out of their bands, with their saved settings and the notes only about them. */
export function removePerformer(performerId: string): {
  removed: string
  rooms: string[]
  notesRemoved: number
} {
  requirePerformer(performerId)
  const room = requireRoom()
  const onStage = readStage(room.id).performers.some(
    (l) => l.performerId === performerId,
  )
  if (onStage) unlinkStagePerformer(room.id, performerId)
  getDatabase().transaction((tx) => {
    tx.delete(mixingPerformerSettings)
      .where(eq(mixingPerformerSettings.performerId, performerId))
      .run()
    tx.delete(mixingBandMembers)
      .where(eq(mixingBandMembers.performerId, performerId))
      .run()
    tx.delete(mixingPerformers)
      .where(eq(mixingPerformers.id, performerId))
      .run()
  })
  const notesRemoved = forgetPerformerNotes(performerId)
  emitMixingEvent({ type: 'performers' })
  return { removed: performerId, rooms: onStage ? [room.id] : [], notesRemoved }
}
