import { createHash } from 'node:crypto'
import { DEFAULT_ACCOUNTS, type DefaultAccount } from '@church-hub/permissions'

import { appLanguage } from './appLanguage'
import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { sealSecret } from '../../service/secret-store/sealSecret'
import { secretPlaces } from '../../service/secret-store/secretPlaces'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from '../../service/sync/pendingSeqSql'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import { defaultAccountName } from '../../service/users/defaultAccountName'
import { generateUserToken } from '../../service/users/generateUserToken'

/**
 * Seeds the default accounts (Public, Worship team, Worship team lead) once
 * per database, passwordless, each named in the app's language as it is
 * then; one new in an update reaches an install that has the others. One
 * the admin deleted or renamed is never made again, and neither is one this
 * device knows its church had (deleted on another device). Runs after
 * add_sync, for the fixed uuids.
 */
export function seedDefaultAccounts(db: Database): void {
  const language = appLanguage(db)
  db.transaction(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      seedOnce(db, `user:${account.key}`, () => {
        if (knowsAccount(db, account)) return
        withTriggersSuppressed(() =>
          insertAccount(db, account, defaultAccountName(account, language)),
        )
        if (isSyncing(db)) queueAccount(db, account)
      })
    }
  })()
}

/** The account is here, or the church had it (a version, a deletion). */
function knowsAccount(db: Database, account: DefaultAccount): boolean {
  return !!db
    .query<{ known: number }, [string]>(
      `SELECT EXISTS (SELECT 1 FROM users WHERE uuid = ?1)
           OR EXISTS (SELECT 1 FROM sync_versions
                       WHERE entity_type = 'user' AND entity_uuid = ?1)
           OR EXISTS (SELECT 1 FROM sync_tombstones
                       WHERE entity_type = 'user' AND entity_uuid = ?1) AS known`,
    )
    .get(account.uuid)?.known
}

/**
 * Dated 0, unqueued (its triggers off), like a device's copy of a church
 * row: any version the church has (renamed, other permissions, deleted)
 * wins over it. A login token of its own, sealed like every stored token.
 */
function insertAccount(
  db: Database,
  account: DefaultAccount,
  name: string,
): void {
  const token = generateUserToken()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  db.run(
    `INSERT INTO users (uuid, name, token, token_hash, is_active,
       is_super_admin, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 0, 0, 0)`,
    [
      account.uuid,
      name,
      sealSecret(token, secretPlaces.userToken(tokenHash)),
      tokenHash,
    ],
  )
  for (const permission of account.permissions) {
    db.run(
      `INSERT INTO user_permissions (user_id, permission)
       SELECT id, ? FROM users WHERE uuid = ?`,
      [permission, account.uuid],
    )
  }
}

function isSyncing(db: Database): boolean {
  return !!db
    .query<{ n: number }, []>(
      'SELECT COUNT(*) AS n FROM sync_config WHERE sync_enabled = 1',
    )
    .get()?.n
}

/**
 * An install that already syncs sends it to its church, as the server's
 * (no author). A new one sends it when it joins a church, with its library.
 */
function queueAccount(db: Database, account: DefaultAccount): void {
  db.run(BUMP_PENDING_SEQ)
  db.run(
    `INSERT INTO sync_pending (entity_type, entity_uuid, queued_at, author, seq)
     VALUES ('user', ?, unixepoch(), NULL, ${PENDING_SEQ})
     ON CONFLICT (entity_type, entity_uuid) DO NOTHING`,
    [account.uuid],
  )
}
