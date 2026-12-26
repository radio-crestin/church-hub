import { unlink } from 'node:fs/promises'

import { sealManifest } from './backupManifest'
import type { CloudBackupFile } from './CloudBackupFile'
import { updateCloudBackupSchedule } from './cloudBackupSchedule'
import { getAccountKey } from './getAccountKey'
import type { ResourceBlob } from './resources/buildResourceBlobs'
import { runCloudJob } from './runCloudJob'
import { uploadBackupFiles } from './uploadBackupFiles'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import { backupTempPath } from '../backupTempPath'
import { runBackupTask } from '../worker/runBackupTask'
import { takeSnapshot } from '../worker/takeSnapshot'

const logger = createLogger('backup')

/**
 * Backs the database up to Church Hub Cloud. The church's own data is
 * gzipped and encrypted on this PC (cipher/backupFileFormat) under a fresh
 * key wrapped with the account key; the shared resources go as plaintext
 * blobs, sent only when the account doesn't store them yet; an encrypted
 * manifest ties them together. Nothing church-private leaves unencrypted.
 */
export function uploadCloudBackup({
  scheduled = false,
}: {
  scheduled?: boolean
} = {}): Promise<CloudBackupFile> {
  const steps = { copying: 10, preparing: 25, encrypting: 15, uploading: 50 }
  return runCloudJob({ kind: 'backup', scheduled, steps }, async (report) => {
    const plainPath = backupTempPath('cloud-backup', 'db')
    const userPath = backupTempPath('cloud-backup', 'chb')
    let blobs: ResourceBlob[] = []
    try {
      const { key, keyVersion } = await getAccountKey()
      await takeSnapshot(plainPath, report)
      const packed = await runBackupTask(
        { type: 'cloud-pack', plainPath, userPath, key, keyVersion },
        report,
      )
      blobs = packed.blobs
      const { userBytes, userSha256 } = packed
      await unlink(plainPath)
      const appVersion = process.env.APP_VERSION || 'dev'
      const manifest = await sealManifest(key, keyVersion, {
        format: 'church-hub-cloud-backup',
        version: 1,
        createdAt: Date.now(),
        appVersion,
        userPart: { sha256: userSha256, sizeBytes: userBytes },
        blobs: blobs.map(({ hash, sizeBytes, label }) => ({
          hash,
          sizeBytes,
          label,
        })),
      })
      const backup = await uploadBackupFiles({
        userPath,
        userBytes,
        manifest,
        blobs,
        appVersion,
        keyVersion,
        report,
      })
      await saveInBackground(() =>
        updateCloudBackupSchedule({ lastBackupAt: Date.now() }),
      )
      logger.info(
        `Cloud backup uploaded: ${userBytes} bytes of church data, ${backup.sentBlobs ?? 0} of ${blobs.length} resource blobs sent`,
      )
      return backup
    } finally {
      await unlink(plainPath).catch(() => {})
      await unlink(userPath).catch(() => {})
      for (const blob of blobs) await unlink(blob.path).catch(() => {})
    }
  })
}
