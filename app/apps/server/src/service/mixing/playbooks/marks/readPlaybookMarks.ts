import { eq } from 'drizzle-orm'

import type { PlaybookMark } from './types'
import { getDatabase } from '../../../../db'
import { mixingPlaybookMarks } from '../../../../db/schema/mixing-playbooks'

/** A day's marks (YYYY-MM-DD). */
export function readPlaybookMarks(day: string): PlaybookMark[] {
  return getDatabase()
    .select()
    .from(mixingPlaybookMarks)
    .where(eq(mixingPlaybookMarks.day, day))
    .all()
    .map((row) => ({
      day: row.day,
      playbookId: row.playbookId,
      step: row.step,
      state: row.state as PlaybookMark['state'],
      byAgent: row.byAgent,
      byUserId: row.byUserId,
      note: row.note,
      markedAt: row.markedAt.getTime(),
    }))
}
