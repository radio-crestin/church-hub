import { readBackupSettings } from '../backup/backupSettings'
import { createBackupBucket } from '../backup/storage/createBackupBucket'
import type { Bindings } from '../types'
import { type AuditEntry, appendAudit } from './auditLog'

export type AppendAudit = (entry: AuditEntry) => Promise<void>

/**
 * The admin audit log (the backup bucket's `admin/audit/`), to append to;
 * 503 not_configured when it isn't, so whatever must be recorded is
 * refused before it happens.
 */
export function openAuditLog(env: Bindings): AppendAudit {
  const bucket = createBackupBucket(readBackupSettings(env).bucket)
  return (entry) => appendAudit(bucket, entry)
}
