import type { Database } from 'bun:sqlite'

/** This install syncs with a church. */
export function isSyncing(db: Database): boolean {
  return !!db
    .query<{ n: number }, []>(
      'SELECT COUNT(*) AS n FROM sync_config WHERE sync_enabled = 1',
    )
    .get()?.n
}
