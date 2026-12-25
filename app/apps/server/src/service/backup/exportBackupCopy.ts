import { unlink } from 'node:fs/promises'

import type { ReportBackupProgress } from './progress/types'
import { runBackupTask } from './worker/runBackupTask'
import { takeSnapshot } from './worker/takeSnapshot'

/**
 * A consistent, checked copy of the database at `path` (a temp file),
 * without the chat and, unless `keepSecrets`, without its saved sign-ins
 * and keys: made on a thread of its own (cleanCopy).
 */
export async function exportBackupCopy(
  path: string,
  { keepSecrets }: { keepSecrets: boolean },
  report: ReportBackupProgress,
): Promise<void> {
  const rawPath = `${path}.raw`
  try {
    await takeSnapshot(rawPath, report)
    await runBackupTask({ type: 'clean', rawPath, path, keepSecrets }, report)
  } finally {
    await unlink(rawPath).catch(() => {})
  }
}
