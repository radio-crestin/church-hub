import { addDeviceAccount } from './addDeviceAccount'
import type { ChurchConnection } from './protocol'
import { getRawDatabase } from '../../../../../server/src/db'
import { saveCloudIdentity } from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { queueWholeLibrary } from '../../../../../server/src/service/sync/cloud/queueWholeLibrary'
import {
  runCloudSyncCycle,
  skipNextCheckIn,
} from '../../../../../server/src/service/sync/cloud/runCloudSyncCycle'
import { upsertSyncConfig } from '../../../../../server/src/service/sync/syncConfigStore'
import {
  SYNCED_TABLES,
  syncedRowsSql,
} from '../../../../../server/src/service/sync/syncedTables'
import { withTriggersSuppressed } from '../../../../../server/src/service/sync/syncStateStore'

/**
 * A joined browser mirrors its church: the rows a new database seeds for
 * itself (the first admin, the default categories and settings) are no
 * one's edits, so they go before the first sync, unsent.
 */
function dropSeededLibrary(): void {
  const db = getRawDatabase()
  withTriggersSuppressed(() => {
    for (const synced of [...SYNCED_TABLES].reverse()) {
      db.run(
        `DELETE FROM ${synced.table} WHERE ${synced.uuidColumn} IN (${syncedRowsSql(synced)})`,
      )
    }
  })
  db.run('DELETE FROM sync_pending')
  db.run('DELETE FROM sync_tombstones')
}

/**
 * A church this browser just founded starts like a new PC: its seeded
 * roles, categories and settings go up as the church's first edits. Only
 * the seeded admin goes: the founder's user comes from the service.
 */
function keepSeededLibrary(): void {
  const users = SYNCED_TABLES.find((synced) => synced.entityType === 'user')
  const db = getRawDatabase()
  withTriggersSuppressed(() => {
    if (users) {
      db.run(`DELETE FROM users WHERE uuid IN (${syncedRowsSql(users)})`)
    }
  })
  queueWholeLibrary()
}

/**
 * Turns a new database into the church's: its identity on the sync service
 * (this browser's device token), cloud sync on, and the device's user when
 * the service named it (the page signs in before the library arrives). The
 * page confirmed the read path and the device just before (joining, or
 * openChurchSession), so the first sync doesn't check in: the next does.
 */
export async function joinChurchDatabase(
  church: ChurchConnection,
): Promise<void> {
  if (church.founded) keepSeededLibrary()
  else dropSeededLibrary()
  if (church.account && !church.founded) addDeviceAccount(church.account)
  await saveCloudIdentity({
    serviceUrl: church.serviceUrl,
    churchId: church.churchId,
    readUrl: church.readUrl,
    deviceId: church.deviceId,
    serverToken: church.token,
    ownerEmail: null,
  })
  await upsertSyncConfig({ syncEnabled: true, transport: 'cloud' })
  skipNextCheckIn()
}

/**
 * The first sync, before the page opens: it reads the church's snapshot and
 * segments straight from its bucket (and, for a church founded here, sends
 * its first library up).
 */
export async function syncChurchDatabase(): Promise<void> {
  const result = await runCloudSyncCycle()
  if (!result.success) {
    throw new Error(`First sync failed: ${result.error ?? 'unknown error'}`)
  }
}
