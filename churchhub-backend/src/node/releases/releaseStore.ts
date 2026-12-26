import { createHash } from 'node:crypto'
import type { BackupBucket, UploadedPart } from '../../backup/storage/createBackupBucket'
import { createReleaseBucket } from '../../releases/createReleaseBucket'
import { isReleaseFilePath } from '../../releases/isReleaseFilePath'
import { releaseFilePath } from '../../releases/releaseFilePath'
import {
  EMPTY_RELEASE_STATE,
  RELEASE_FILES_PREFIX,
  RELEASE_STATE_KEY,
  type ReleaseState,
  type StoredFile,
} from '../../releases/types'
import type { Bindings } from '../../types'
import { inParts } from './inParts'

/** An upload this old was left by a hub that stopped while copying. */
const ABANDONED_MS = 24 * 60 * 60 * 1000
const MAX_WRITE_TRIES = 5

/**
 * All the copying may do with the bucket, whose keys open every church's
 * files too: read and write the one record, and add, list and remove files
 * under `releases/files/<sha256>/<name>`. Any other key is refused here.
 */
export interface ReleaseStore {
  /** Changes the record with a compare-and-swap; nothing is written when nothing changes. */
  update(change: (state: ReleaseState) => ReleaseState): Promise<ReleaseState>
  /** The stored files' paths. */
  list(): Promise<string[]>
  /**
   * Stores a file as it arrives, 8 MB at a time. It exists only once its
   * size and SHA-256 are the ones asked for: else nothing of it is kept.
   */
  save(file: StoredFile, body: AsyncIterable<Uint8Array>): Promise<void>
  remove(path: string): Promise<void>
  abortAbandoned(now: number): Promise<void>
}

function keyOf(path: string): string {
  if (!isReleaseFilePath(path)) throw new Error(`not a release's file: ${path}`)
  return `${RELEASE_FILES_PREFIX}${path}`
}

export function createReleaseStore(env: Bindings): ReleaseStore {
  const bucket = createReleaseBucket(env)
  if (!bucket) throw new Error('the bucket is not set up (S3_*)')
  return {
    update: (change) => update(bucket, change),
    async list() {
      const objects = await bucket.list(RELEASE_FILES_PREFIX)
      return objects
        .map(({ key }) => key.slice(RELEASE_FILES_PREFIX.length))
        .filter(isReleaseFilePath)
    },
    save: (file, body) => save(bucket, file, body),
    remove: (path) => bucket.delete(keyOf(path)),
    async abortAbandoned(now) {
      for (const upload of await bucket.listMultipartUploads(RELEASE_FILES_PREFIX)) {
        const path = upload.key.slice(RELEASE_FILES_PREFIX.length)
        if (now - upload.initiatedAt < ABANDONED_MS) continue
        await bucket.abortMultipartUpload(keyOf(path), upload.uploadId)
      }
    },
  }
}

async function update(
  bucket: BackupBucket,
  change: (state: ReleaseState) => ReleaseState
): Promise<ReleaseState> {
  for (let attempt = 0; attempt < MAX_WRITE_TRIES; attempt++) {
    const found = await bucket.get(RELEASE_STATE_KEY)
    const next = change(found ? (JSON.parse(found.text) as ReleaseState) : EMPTY_RELEASE_STATE)
    const text = JSON.stringify(next)
    if (text === found?.text) return next
    const condition = found ? { ifMatch: found.etag } : { ifNoneMatch: '*' as const }
    if (await bucket.put(RELEASE_STATE_KEY, text, condition)) return next
  }
  throw new Error('the record of the releases kept changing')
}

async function save(bucket: BackupBucket, file: StoredFile, body: AsyncIterable<Uint8Array>) {
  const key = keyOf(releaseFilePath(file))
  const uploadId = await bucket.createMultipartUpload(key)
  try {
    const hash = createHash('sha256')
    const parts: UploadedPart[] = []
    let size = 0
    for await (const bytes of inParts(body)) {
      hash.update(bytes)
      size += bytes.byteLength
      if (size > file.size) break
      const partNumber = parts.length + 1
      const etag = await bucket.uploadPart(key, uploadId, partNumber, bytes)
      parts.push({ partNumber, etag, size: bytes.byteLength })
    }
    if (size !== file.size) {
      throw new Error(`${file.storedAs} is not whole: ${size} bytes instead of ${file.size}`)
    }
    if (hash.digest('hex') !== file.sha256) {
      throw new Error(`${file.storedAs} is not the published file: its SHA-256 differs`)
    }
    await bucket.completeMultipartUpload(key, uploadId, parts)
  } catch (error) {
    await bucket.abortMultipartUpload(key, uploadId).catch((abortError: Error) => {
      console.error(`[releases] upload of ${key} not aborted: ${abortError.message}`)
    })
    throw error
  }
}
