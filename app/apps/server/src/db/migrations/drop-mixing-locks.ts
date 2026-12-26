import type { Database } from 'bun:sqlite'

/** Nothing is held from automation after a move by hand any more (CH-380): the table of held controls goes. */
export function dropMixingLocks(db: Database): void {
  db.run('DROP TABLE IF EXISTS mixing_locks')
}
