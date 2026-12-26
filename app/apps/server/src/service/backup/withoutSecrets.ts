import { withoutTriggers } from './cloud/resources/withoutTriggers'
import type { Database } from 'bun:sqlite'
import { createLogger } from '../../utils/logger'
import { SECRET_COLUMNS } from '../secret-store/stored-secrets/secretColumns'
import { stripSecrets } from '../secret-store/stored-secrets/stripSecrets'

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
