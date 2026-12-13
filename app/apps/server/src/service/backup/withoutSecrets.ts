import { withoutTriggers } from './cloud/resources/withoutTriggers'
import { Database } from 'bun:sqlite'
import { createLogger } from '../../utils/logger'
import { checkpointAndExport } from '../database'
import { SECRET_COLUMNS, stripSecrets } from '../secret-store/stored-secrets'

const logger = createLogger('backup')

/** What stripping writes to: the secrets' tables, the settings, cloud sync's own. */
const TOUCHED_TABLES = [
  ...new Set([
    ...SECRET_COLUMNS.map((column) => column.table),
    'app_settings',
    'sync_versions',
    'sync_config',
  ]),
]

/**
 * Takes every secret out of a backup copy (stripSecrets), with the sync
 * triggers out of the way: it is no edit of the church's library. The
 * caller compacts the copy afterwards, so no freed page keeps a secret.
 */
export function removeSecrets(db: Database): void {
  withoutTriggers(db, TOUCHED_TABLES, () => {
    const stripped = stripSecrets(db)
    logger.info(
      `Backup copy made without its saved sign-ins and keys: ${[...stripped].join(', ') || 'none saved'}`,
    )
  })
}

/**
 * A WAL-safe copy of the database at `path` with no secret in it: what a
 * Google Drive backup uploads. Only a backup saved to a file on this
 * computer keeps them (sealed with this computer's key).
 */
export async function exportWithoutSecrets(path: string): Promise<void> {
  const exported = await checkpointAndExport(path)
  if (!exported.success) throw new Error(exported.error || 'export_failed')
  const db = new Database(path)
  try {
    removeSecrets(db)
    db.run('VACUUM')
    db.run('PRAGMA wal_checkpoint(TRUNCATE)')
  } finally {
    // Its statements finalized: the temp copy is let go now (Windows won't
    // delete an open file).
    db.close(true)
  }
}
