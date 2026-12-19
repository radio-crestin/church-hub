import { checkBackupCopy } from './checkBackupCopy'
import { openTempCopy } from './openTempCopy'
import { snapshotDatabase } from './snapshotDatabase'
import { removeChat } from './withoutChat'
import { removeSecrets } from './withoutSecrets'

/**
 * A consistent snapshot of the database at `path` (a temp file,
 * snapshotDatabase), without the chat (removeChat) and, unless
 * `keepSecrets`, without its saved sign-ins and keys (removeSecrets): only a
 * backup saved on this computer keeps those, sealed with its key. Compacted,
 * so no freed page keeps either, then checked (checkBackupCopy).
 */
export async function exportBackupCopy(
  path: string,
  { keepSecrets }: { keepSecrets: boolean },
): Promise<void> {
  snapshotDatabase(path)
  const db = openTempCopy(path)
  try {
    removeChat(db)
    if (!keepSecrets) removeSecrets(db)
    db.run('VACUUM')
  } finally {
    // Its statements finalized: the temp copy is let go now (Windows won't
    // delete an open file).
    db.close(true)
  }
  checkBackupCopy(path)
}
