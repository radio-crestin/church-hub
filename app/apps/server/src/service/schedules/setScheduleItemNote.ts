import { and, eq } from 'drizzle-orm'

import { toNote } from './toNote'
import type { OperationResult } from './types'
import { getDatabase } from '../../db'
import { scheduleItems, schedules } from '../../db/schema'
import { createLogger } from '../../utils/logger'

const logger = createLogger('schedules')

/**
 * Writes the note of a presentation's item, or a blank screen's text; an
 * empty one removes it.
 */
export function setScheduleItemNote(
  scheduleId: number,
  itemId: number,
  note: unknown,
): OperationResult {
  const db = getDatabase()
  const now = new Date()
  const updated = db
    .update(scheduleItems)
    .set({ note: toNote(note), updatedAt: now })
    .where(
      and(
        eq(scheduleItems.id, itemId),
        eq(scheduleItems.scheduleId, scheduleId),
      ),
    )
    .returning({ id: scheduleItems.id })
    .all()
  if (updated.length === 0) {
    logger.warning(`Item ${itemId} not found in presentation ${scheduleId}`)
    return { success: false, error: 'Schedule item not found' }
  }
  db.update(schedules)
    .set({ updatedAt: now })
    .where(eq(schedules.id, scheduleId))
    .run()
  return { success: true }
}
