import { type Stats, statSync } from 'node:fs'

import { getDatabasePath } from '../../utils/paths'

/** Copying a journal this large into the database is worth a moment of its own. */
export const LARGE_JOURNAL_BYTES = 4 * 1024 * 1024

export const journalPath = () => `${getDatabasePath()}-wal`

/** The database's journal (its -wal file), or undefined without one. */
export function journalFile(): Stats | undefined {
  return statSync(journalPath(), { throwIfNoEntry: false })
}
