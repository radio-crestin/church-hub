import { createWriteStream } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'

import { openManifest } from './backupManifest'
import { CloudBackupError } from './CloudBackupError'
import {
  readCloudBackupCredential,
  saveCloudBackupCredential,
} from './cloudBackupCredential'
import { cloudBackupRequest } from './cloudBackupRequest'
import { getAccountKey } from './getAccountKey'
import { runCloudJob } from './runCloudJob'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import { rebuildSearchIndexes } from '../../search-index/rebuildSearchIndexes'
import { dismissResetFeature } from '../../secret-store/stored-secrets'
import { backupTempPath } from '../backupTempPath'
import { importKeepingSignIns } from '../importKeepingSignIns'
import { runBackupTask } from '../worker/runBackupTask'

const logger = createLogger('backup')
const DOWNLOAD_TIMEOUT_MS = 30 * 60 * 1000

const unreadable = () => new CloudBackupError('backup_unreadable', 422)

interface DownloadUrls {
  manifestUrl: string
  userPartUrl: string
  blobs: { hash: string; url: string }[]
  keyVersion: number
}

/** Downloads a file to `path`, saying each piece's size as it arrives. */
async function fetchTo(
  url: string,
  path: string,
  onBytes: (bytes: number) => void,
): Promise<void> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  }).catch(() => null)
  if (!response?.ok || !response.body) {
    throw new CloudBackupError('download_failed')
  }
  // Node's own type of the stream: the web's lacks its async iterator.
  const body = response.body as unknown as AsyncIterable<Uint8Array>
  async function* pieces() {
    for await (const chunk of body) {
      onBytes(chunk.length)
      yield chunk
    }
  }
  await pipeline(pieces, createWriteStream(path)).catch(() => {
    throw new CloudBackupError('download_failed')
  })
}

/**
 * Restores a cloud backup. The manifest is decrypted; the user part must
 * match the hash it names, and every resource blob its own: any difference
 * fails as backup_unreadable before anything is replaced. The church's data
 * and the resources are put back together in a temp copy, on a thread of
 * its own (worker/unpackCloudCopy), swapped in
 * with importKeepingSignIns (the current database is kept to fall back on,
 * the users keep their sign-ins), and
 * the search indexes are rebuilt. This PC stays signed in as it was.
 */
export function restoreCloudBackup(backupId: string) {
  const steps = { downloading: 60, unpacking: 20, restoring: 20 }
  return runCloudJob({ kind: 'restore', steps }, async (report) => {
    const sealedPath = backupTempPath('cloud-restore', 'chb')
    const plainPath = backupTempPath('cloud-restore', 'db')
    let blobs: { hash: string; path: string }[] = []
    try {
      const urls = await cloudBackupRequest<DownloadUrls>(
        'POST',
        `/backup/backups/${encodeURIComponent(backupId)}/download`,
      )
      const { key } = await getAccountKey()
      const manifestResponse = await fetch(urls.manifestUrl).catch(() => null)
      if (!manifestResponse?.ok) throw new CloudBackupError('download_failed')
      const manifest = await openManifest(
        key,
        urls.keyVersion,
        Buffer.from(await manifestResponse.arrayBuffer()),
      ).catch(() => {
        throw unreadable()
      })

      const total = manifest.blobs.reduce(
        (sum, blob) => sum + blob.sizeBytes,
        manifest.userPart.sizeBytes,
      )
      let done = 0
      const onBytes = (bytes: number) => {
        done += bytes
        report('downloading', { done, total, inBytes: true })
      }
      await fetchTo(urls.userPartUrl, sealedPath, onBytes)
      const urlOf = new Map(urls.blobs.map(({ hash, url }) => [hash, url]))
      blobs = manifest.blobs.map(({ hash }) => ({
        hash,
        path: backupTempPath(`cloud-restore-${hash.slice(0, 16)}`, 'gz'),
      }))
      for (const { hash, path } of blobs) {
        const url = urlOf.get(hash)
        if (!url) throw unreadable()
        await fetchTo(url, path, onBytes)
      }
      await runBackupTask(
        {
          type: 'cloud-unpack',
          sealedPath,
          sha256: manifest.userPart.sha256,
          plainPath,
          key,
          keyVersion: urls.keyVersion,
          blobs,
        },
        report,
      )

      report('restoring')
      const signedIn = readCloudBackupCredential()
      const result = await importKeepingSignIns(plainPath, (done, total) =>
        report('restoring', { done, total }),
      )
      await saveInBackground(() => {
        saveCloudBackupCredential(signedIn)
        if (signedIn) dismissResetFeature('cloud-backup')
      })
      if (!result.success) {
        logger.error(`Cloud restore failed: ${result.message}`)
        throw new CloudBackupError('restore_failed', 500)
      }
      await rebuildSearchIndexes({
        songs: true,
        songsChanged: true,
        bible: true,
      })
      logger.info(`Cloud backup restored (${blobs.length} resource blobs)`)
      return { requiresRestart: result.requiresRestart }
    } finally {
      await unlink(sealedPath).catch(() => {})
      await unlink(plainPath).catch(() => {})
      for (const { path } of blobs) await unlink(path).catch(() => {})
    }
  })
}
