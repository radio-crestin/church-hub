import { appendAudit } from '../../admin/auditLog'
import { readBackupSettings } from '../../backup/backupSettings'
import { createBackupBucket } from '../../backup/storage/createBackupBucket'
import type { Bindings } from '../../types'
import { createSyncStore } from '../state/createSyncStore'
import { sweepAdminDevices } from './sweepAdminDevices'

/**
 * The Node runtime's periodic sweep of super admins' devices
 * (sweepAdminDevices). Without cloud sync or the audit log no admin device
 * can exist, so there is nothing to do.
 */
export async function runAdminDeviceSweep(env: Bindings): Promise<void> {
  if (!env.SYNC_SECRET || !env.BACKUP_SECRET) return
  try {
    const bucket = createBackupBucket(readBackupSettings(env).bucket)
    const revoked = await sweepAdminDevices(env, createSyncStore(env), (entry) =>
      appendAudit(bucket, entry)
    )
    if (revoked > 0) console.log(`[admin] revoked ${revoked} admin device(s)`)
  } catch (error) {
    console.error('[admin] sweeping admin devices failed:', error)
  }
}
