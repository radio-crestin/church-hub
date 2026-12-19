import { DEFAULT_ACCOUNTS } from '@church-hub/permissions'

import { defaultAccountName } from './defaultAccountName'
import { getRawDatabase } from '../../db/connection'
import { appLanguage } from '../../db/migrations/appLanguage'
import { withTriggersSuppressed } from '../sync/syncStateStore'

/**
 * Names the default accounts in the app's language once it is chosen. A new
 * install seeds them before its first-run setup asks for a language, so a
 * church that picks English would keep "Echipa de laudă". Only an account
 * still as this install seeded it changes: never edited (dated 0), named in
 * one of the app's languages, and unknown to its church.
 */
export function nameDefaultAccounts(): void {
  const db = getRawDatabase()
  const language = appLanguage(db)
  withTriggersSuppressed(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      db.run(
        `UPDATE users SET name = ?1
          WHERE uuid = ?2 AND updated_at = 0 AND name IN (?3, ?4)
            AND NOT EXISTS (SELECT 1 FROM sync_versions
                             WHERE entity_type = 'user' AND entity_uuid = ?2)`,
        [
          defaultAccountName(account, language),
          account.uuid,
          defaultAccountName(account, 'en'),
          defaultAccountName(account, 'ro'),
        ],
      )
    }
  })
}
