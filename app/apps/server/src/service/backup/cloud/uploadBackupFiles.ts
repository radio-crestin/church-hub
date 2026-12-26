import { CloudBackupError } from './CloudBackupError'
import type { CloudBackupFile } from './CloudBackupFile'
import { cloudBackupRequest } from './cloudBackupRequest'
import type { ResourceBlob } from './resources/buildResourceBlobs'
import type { ReportBackupProgress } from '../progress/types'

/** URLs asked for at a time, so none expires before its turn. */
const BATCH = 8
const PUT_ATTEMPTS = 3
const PUT_TIMEOUT_MS = 10 * 60 * 1000

interface StartedUpload {
  backupId: string
  partSize: number
  partCount: number
  missingBlobs: string[]
}

/**
 * PUTs a body to a presigned URL (signed for its exact length, and for any
 * `headers` it must send), retrying. A whole file the store already has
 * (412 to If-None-Match: *) is done: files are never overwritten.
 */
async function put(
  url: string,
  body: Blob,
  headers: Record<string, string> = {},
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      method: 'PUT',
      body,
      headers,
      signal: AbortSignal.timeout(PUT_TIMEOUT_MS),
    }).catch(() => null)
    if (response?.ok) return
    if (response?.status === 412 && headers['If-None-Match']) return
    if (attempt >= PUT_ATTEMPTS) throw new CloudBackupError('upload_failed')
  }
}

const batches = <T>(items: T[]) =>
  Array.from({ length: Math.ceil(items.length / BATCH) }, (_, i) =>
    items.slice(i * BATCH, (i + 1) * BATCH),
  )

/**
 * Sends one backup: the service checks the quota and answers which blobs it
 * lacks; the user part goes up in parts, the manifest and those blobs as
 * whole files, each straight to the bucket through a presigned URL. A
 * failed upload is cancelled, so its reserved space is freed.
 */
export async function uploadBackupFiles(input: {
  userPath: string
  userBytes: number
  manifest: Buffer
  blobs: ResourceBlob[]
  appVersion: string
  keyVersion: number
  report: ReportBackupProgress
}): Promise<CloudBackupFile> {
  const upload = await cloudBackupRequest<StartedUpload>(
    'POST',
    '/backup/uploads',
    {
      userBytes: input.userBytes,
      manifestBytes: input.manifest.length,
      blobs: input.blobs.map(({ hash, sizeBytes }) => ({ hash, sizeBytes })),
      appVersion: input.appVersion,
      keyVersion: input.keyVersion,
    },
  )
  const base = `/backup/uploads/${encodeURIComponent(upload.backupId)}`
  const missing = new Set(upload.missingBlobs)
  const total = input.blobs
    .filter((blob) => missing.has(blob.hash))
    .reduce(
      (sum, blob) => sum + blob.sizeBytes,
      input.userBytes + input.manifest.length,
    )
  let done = 0
  const sent = (bytes: number) => {
    done += bytes
    input.report('uploading', { done, total, inBytes: true })
  }
  sent(0)
  try {
    const user = Bun.file(input.userPath)
    const partNumbers = Array.from(
      { length: upload.partCount },
      (_, i) => i + 1,
    )
    for (const batch of batches(partNumbers)) {
      const { parts } = await cloudBackupRequest<{
        parts: { partNumber: number; url: string }[]
      }>('POST', `${base}/parts`, { partNumbers: batch })
      for (const part of parts) {
        const start = (part.partNumber - 1) * upload.partSize
        const slice = user.slice(start, start + upload.partSize)
        await put(part.url, slice)
        sent(slice.size)
      }
    }
    const pathOf = new Map(input.blobs.map((blob) => [blob.hash, blob.path]))
    for (const batch of batches(['manifest', ...upload.missingBlobs])) {
      const { files } = await cloudBackupRequest<{
        files: { name: string; url: string; headers: Record<string, string> }[]
      }>('POST', `${base}/files`, { files: batch })
      for (const file of files) {
        const body =
          file.name === 'manifest'
            ? new Blob([new Uint8Array(input.manifest)])
            : Bun.file(pathOf.get(file.name) as string)
        await put(file.url, body, file.headers)
        sent(body.size)
      }
    }
    const backup = await cloudBackupRequest<CloudBackupFile>(
      'POST',
      `${base}/complete`,
    )
    return { ...backup, sentBlobs: upload.missingBlobs.length }
  } catch (error) {
    await cloudBackupRequest('DELETE', base).catch(() => {})
    throw error
  }
}
