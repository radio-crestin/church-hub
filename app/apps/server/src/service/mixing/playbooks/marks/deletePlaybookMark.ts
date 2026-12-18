import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingPlaybookMarks } from '../../../../db/schema/mixing-playbooks'
import { emitMixingEvent } from '../../mixingEvents'

/** Takes a step's mark of a day away: it is to do again. */
export function deletePlaybookMark(
  day: string,
  playbookId: string,
  step: number,
): void {
  getDatabase()
    .delete(mixingPlaybookMarks)
    .where(
      and(
        eq(mixingPlaybookMarks.day, day),
        eq(mixingPlaybookMarks.playbookId, playbookId),
        eq(mixingPlaybookMarks.step, step),
      ),
    )
    .run()
  emitMixingEvent({ type: 'playbooks' })
}
