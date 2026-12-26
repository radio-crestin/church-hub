import { createReadStream, createWriteStream } from 'node:fs'
import { stat, unlink } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'

import type { TaskOf, TaskProgress } from './types'
import { backupTempPath } from '../backupTempPath'
import { checkBackupCopy } from '../checkBackupCopy'
import { createEncryptStream } from '../cloud/cipher/createEncryptStream'
import {
  buildResourceBlobs,
  type ResourceBlob,
} from '../cloud/resources/buildResourceBlobs'
import { planResources } from '../cloud/resources/planResources'
import { readPublishedLibrary } from '../cloud/resources/readPublishedLibrary'
import { stripResources } from '../cloud/resources/stripResources'
import { sha256File } from '../cloud/sha256File'
import { openTempCopy } from '../openTempCopy'
import type { ReportBackupProgress } from '../progress/types'
import { removeChat } from '../withoutChat'
import { removeSecrets } from '../withoutSecrets'

export interface PackedCloudCopy {
  /** The church's own data, encrypted at the task's `userPath`. */
  userBytes: number
  userSha256: string
  blobs: ResourceBlob[]
}

/** Takes the shared resources out of the copy, as blobs (their paths go in `blobPaths` as they are written). */
async function splitCopy(
  plainPath: string,
  blobPaths: string[],
  report: ReportBackupProgress,
): Promise<ResourceBlob[]> {
  const published = await readPublishedLibrary()
  const db = openTempCopy(plainPath)
  try {
    removeSecrets(db)
    removeChat(db)
    const plan = planResources(db, published)
    const blobs = await buildResourceBlobs(
      db,
      plan,
      (hash) => {
        const path = backupTempPath(`cloud-blob-${hash.slice(0, 16)}`, 'gz')
        blobPaths.push(path)
        return path
      },
      (done, total) => report('preparing', { done, total }),
    )
    stripResources(db, plan)
    return blobs
  } finally {
    // Closed now, its statements finalized: a plain close() keeps the file
    // open while one lives, and Windows refuses to delete it (a 500).
    db.close(true)
  }
}

/** Gzips and encrypts the copy into `userPath`. */
async function encryptCopy(
  { plainPath, userPath, key, keyVersion }: Omit<TaskOf<'cloud-pack'>, 'type'>,
  report: ReportBackupProgress,
): Promise<void> {
  const { size: total } = await stat(plainPath)
  let done = 0
  await pipeline(
    createReadStream(plainPath),
    async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) {
        done += chunk.length
        report('encrypting', { done, total })
        yield chunk
      }
    },
    createGzip(),
    createEncryptStream(Buffer.from(key), keyVersion),
    createWriteStream(userPath),
  )
}

/**
 * Splits the snapshot at `plainPath` into resource blobs (Bible texts, the
 * slides of songs exactly as a public source publishes them: plaintext,
 * content-addressed) and the church's own data (resources/planResources),
 * written as temp files; the copy keeps only the church's data, without its
 * saved sign-ins and keys (removeSecrets) nor the chat (removeChat).
 * Checked, it is gzipped and encrypted (cipher/backupFileFormat) into
 * `userPath`. A failure leaves no blob file behind.
 */
export async function packCloudCopy(
  { plainPath, userPath, key, keyVersion }: TaskOf<'cloud-pack'>,
  { report }: TaskProgress,
): Promise<PackedCloudCopy> {
  report('preparing')
  const blobPaths: string[] = []
  try {
    const blobs = await splitCopy(plainPath, blobPaths, report)
    checkBackupCopy(plainPath)
    await encryptCopy({ plainPath, userPath, key, keyVersion }, report)
    const { size: userBytes } = await stat(userPath)
    return { userBytes, userSha256: await sha256File(userPath), blobs }
  } catch (error) {
    for (const path of blobPaths) await unlink(path).catch(() => {})
    throw error
  }
}
