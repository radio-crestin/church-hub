import { createHash } from 'node:crypto'

import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { sealSecret } from '../../service/secret-store/sealSecret'
import { secretPlaces } from '../../service/secret-store/secretPlaces'
import { BUMP_PENDING_SEQ, PENDING_SEQ } from '../../service/sync/pendingSeqSql'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import { generateUserToken } from '../../service/users/generateUserToken'
import {
  PUBLIC_USER_NAME,
  PUBLIC_USER_PERMISSIONS,
  PUBLIC_USER_UUID,
} from '../../service/users/publicUser'

/** The Public account, as a seedOnce item. */
const PUBLIC_USER_DEFAULT = 'user:public'

/**
 * Seeds the Public account once per database: songs and the Bible, read
 * only, passwordless. One the admin deleted or renamed is never made again,
 * and neither is one this device knows its church had (deleted on another
 * device). Runs after add_sync, for the fixed uuid.
 */
export function seedPublicUser(db: Database): void {
  db.transaction(() =>
    seedOnce(db, PUBLIC_USER_DEFAULT, () => {
      if (knowsPublicUser(db)) return
      withTriggersSuppressed(() => insertPublicUser(db))
      if (isSyncing(db)) queuePublicUser(db)
    }),
  )()
}

/** The account is here, or the church had it (a version, a deletion). */
function knowsPublicUser(db: Database): boolean {
  return !!db
    .query<{ known: number }, [string]>(
      `SELECT EXISTS (SELECT 1 FROM users WHERE uuid = ?1)
           OR EXISTS (SELECT 1 FROM sync_versions
                       WHERE entity_type = 'user' AND entity_uuid = ?1)
           OR EXISTS (SELECT 1 FROM sync_tombstones
                       WHERE entity_type = 'user' AND entity_uuid = ?1) AS known`,
    )
    .get(PUBLIC_USER_UUID)?.known
}

/**
 * Dated 0, unqueued (its triggers off), like a device's copy of a church
 * row: any version the church has (renamed, other permissions, deleted)
 * wins over it. A login token of its own, sealed like every stored token.
 */
function insertPublicUser(db: Database): void {
  const token = generateUserToken()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  db.run(
    `INSERT INTO users (uuid, name, token, token_hash, is_active,
       is_super_admin, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 0, 0, 0)`,
    [
      PUBLIC_USER_UUID,
      PUBLIC_USER_NAME,
      sealSecret(token, secretPlaces.userToken(tokenHash)),
      tokenHash,
    ],
  )
  for (const permission of PUBLIC_USER_PERMISSIONS) {
    db.run(
      `INSERT INTO user_permissions (user_id, permission)
       SELECT id, ? FROM users WHERE uuid = ?`,
      [permission, PUBLIC_USER_UUID],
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
function queuePublicUser(db: Database): void {
  db.run(BUMP_PENDING_SEQ)
  db.run(
    `INSERT INTO sync_pending (entity_type, entity_uuid, queued_at, author, seq)
     VALUES ('user', ?, unixepoch(), NULL, ${PENDING_SEQ})
     ON CONFLICT (entity_type, entity_uuid) DO NOTHING`,
    [PUBLIC_USER_UUID],
  )
}
