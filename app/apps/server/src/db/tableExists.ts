import type { Database } from 'bun:sqlite'

/** Whether the database has the table. */
export const tableExists = (db: Database, name: string): boolean =>
  db
    .query<{ n: number }, [string]>(
      "SELECT 1 AS n FROM sqlite_master WHERE type = 'table' AND name = ?",
    )
    .get(name) !== null
