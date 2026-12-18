import { and, lt, ne } from 'drizzle-orm'

import { ONCE } from './markDay'
import { getDatabase } from '../../../../db'
import { mixingPlaybookMarks } from '../../../../db/schema/mixing-playbooks'

/** Drops the marks of days before `day` (YYYY-MM-DD); those of a playbook set up once stay. */
export function deletePlaybookMarksBefore(day: string): void {
  getDatabase()
    .delete(mixingPlaybookMarks)
    .where(
      and(lt(mixingPlaybookMarks.day, day), ne(mixingPlaybookMarks.day, ONCE)),
    )
    .run()
}
