import { eq } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { backupConfig } from '../../db/schema'
import { saveInBackground } from '../../db/writeTurns'

export interface BackupConfig {
  autoBackupEnabled: boolean
  intervalHours: number
  /** Number of most-recent backups kept in Drive; older ones are pruned. */
  maxBackups: number
  lastBackupAt: number | null
  /**
   * Folder each backup is also written to as a plain file. Null (the default)
   * means local backups are off — the path is the operator's choice.
   */
  localBackupPath: string | null
  lastLocalBackupAt: number | null
}

const DEFAULT_CONFIG: BackupConfig = {
  autoBackupEnabled: false,
  intervalHours: 24,
  maxBackups: 5,
  lastBackupAt: null,
  localBackupPath: null,
  lastLocalBackupAt: null,
}

/**
 * Reads the single-row backup configuration, returning defaults when unset.
 */
export async function getBackupConfig(): Promise<BackupConfig> {
  const db = getDatabase()
  const rows = await db.select().from(backupConfig).limit(1)

  const row = rows[0]
  if (!row) {
    return { ...DEFAULT_CONFIG }
  }

  return {
    autoBackupEnabled: row.autoBackupEnabled,
    intervalHours: row.intervalHours,
    maxBackups: row.maxBackups,
    lastBackupAt: row.lastBackupAt ? row.lastBackupAt.getTime() : null,
    localBackupPath: row.localBackupPath,
    lastLocalBackupAt: row.lastLocalBackupAt
      ? row.lastLocalBackupAt.getTime()
      : null,
  }
}

/**
 * Upserts the single-row backup configuration. Only provided fields change.
 * Saved in its turn: a backup ends while other heavy jobs may write.
 */
export async function upsertBackupConfig(
  patch: Partial<BackupConfig>,
): Promise<BackupConfig> {
  await saveInBackground(() => writeBackupConfig(patch))
  return getBackupConfig()
}

function writeBackupConfig(patch: Partial<BackupConfig>): void {
  const db = getDatabase()
  const existing = db.select().from(backupConfig).limit(1).get()

  const toDate = (value: number | null | undefined) =>
    value === undefined ? undefined : value === null ? null : new Date(value)

  const lastBackupAt = toDate(patch.lastBackupAt)
  const lastLocalBackupAt = toDate(patch.lastLocalBackupAt)

  if (!existing) {
    db.insert(backupConfig)
      .values({
        autoBackupEnabled:
          patch.autoBackupEnabled ?? DEFAULT_CONFIG.autoBackupEnabled,
        intervalHours: patch.intervalHours ?? DEFAULT_CONFIG.intervalHours,
        maxBackups: patch.maxBackups ?? DEFAULT_CONFIG.maxBackups,
        lastBackupAt: lastBackupAt ?? null,
        localBackupPath:
          patch.localBackupPath ?? DEFAULT_CONFIG.localBackupPath,
        lastLocalBackupAt: lastLocalBackupAt ?? null,
      })
      .run()
  } else {
    db.update(backupConfig)
      .set({
        ...(patch.autoBackupEnabled !== undefined && {
          autoBackupEnabled: patch.autoBackupEnabled,
        }),
        ...(patch.intervalHours !== undefined && {
          intervalHours: patch.intervalHours,
        }),
        ...(patch.maxBackups !== undefined && {
          maxBackups: patch.maxBackups,
        }),
        ...(lastBackupAt !== undefined && { lastBackupAt }),
        ...(patch.localBackupPath !== undefined && {
          localBackupPath: patch.localBackupPath,
        }),
        ...(lastLocalBackupAt !== undefined && { lastLocalBackupAt }),
        updatedAt: new Date(),
      })
      .where(eq(backupConfig.id, existing.id))
      .run()
  }
}
