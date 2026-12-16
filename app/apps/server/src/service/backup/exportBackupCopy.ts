import { removeChat } from './withoutChat'
import { removeSecrets } from './withoutSecrets'
import { Database } from 'bun:sqlite'
import { checkpointAndExport } from '../database'

/**
 * A WAL-safe copy of the database at `path` (a temp file), without the chat
 * (removeChat) and, unless `keepSecrets`, without its saved sign-ins and keys
 * (removeSecrets): only a backup saved on this computer keeps those, sealed
 * with its key. Compacted, so no freed page keeps either.
 */
export async function exportBackupCopy(
  path: string,
  { keepSecrets }: { keepSecrets: boolean },
): Promise<void> {
  const exported = await checkpointAndExport(path)
  if (!exported.success) throw new Error(exported.error || 'export_failed')
  const db = new Database(path)
  try {
    removeChat(db)
    if (!keepSecrets) removeSecrets(db)
    db.run('VACUUM')
    db.run('PRAGMA wal_checkpoint(TRUNCATE)')
  } finally {
    // Its statements finalized: the temp copy is let go now (Windows won't
    // delete an open file).
    db.close(true)
  }
}
