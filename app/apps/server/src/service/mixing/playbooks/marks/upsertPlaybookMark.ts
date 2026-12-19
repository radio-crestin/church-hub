import type { PlaybookMark } from './types'
import { getDatabase } from '../../../../db'
import { mixingPlaybookMarks } from '../../../../db/schema/mixing-playbooks'
import { emitMixingEvent } from '../../mixingEvents'

/** Marks a step done or skipped for its day (one mark per day and step). */
export function upsertPlaybookMark(mark: PlaybookMark): void {
  const values = {
    state: mark.state,
    byAgent: mark.byAgent,
    byUserId: mark.byUserId,
    note: mark.note,
    markedAt: new Date(mark.markedAt),
  }
  getDatabase()
    .insert(mixingPlaybookMarks)
    .values({
      day: mark.day,
      playbookId: mark.playbookId,
      step: mark.step,
      ...values,
    })
    .onConflictDoUpdate({
      target: [
        mixingPlaybookMarks.day,
        mixingPlaybookMarks.playbookId,
        mixingPlaybookMarks.step,
      ],
      set: values,
    })
    .run()
  emitMixingEvent({ type: 'playbooks' })
}
