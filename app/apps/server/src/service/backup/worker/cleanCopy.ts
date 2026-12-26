import { contentBytes } from './snapshotDatabase'
import type { TaskOf, TaskProgress } from './types'
import { checkBackupCopy } from '../checkBackupCopy'
import { openTempCopy } from '../openTempCopy'
import { removeChat } from '../withoutChat'
import { removeSecrets } from '../withoutSecrets'

/**
 * Writes the snapshot at `rawPath` to `path` without the chat (removeChat)
 * and, unless `keepSecrets`, without its saved sign-ins and keys
 * (removeSecrets): only a backup saved on this computer keeps those, sealed
 * with its key. Written anew (`VACUUM INTO`), so no freed page keeps
 * either, then checked (checkBackupCopy).
 */
export function cleanCopy(
  { rawPath, path, keepSecrets }: TaskOf<'clean'>,
  { report, growing }: TaskProgress,
): void {
  report('preparing')
  const db = openTempCopy(rawPath)
  try {
    removeChat(db)
    if (!keepSecrets) removeSecrets(db)
    growing('preparing', path, contentBytes(db))
    db.run('VACUUM INTO ?', [path])
  } finally {
    // Its statements finalized: the temp copy is let go now (Windows won't
    // delete an open file).
    db.close(true)
  }
  report('checking')
  checkBackupCopy(path)
}
