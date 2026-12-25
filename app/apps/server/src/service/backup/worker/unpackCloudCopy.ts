import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, readFileSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { createGunzip, gunzipSync } from 'node:zlib'

import type { TaskOf, TaskProgress } from './types'
import { Database } from 'bun:sqlite'
import { CloudBackupError } from '../cloud/CloudBackupError'
import { createDecryptStream } from '../cloud/cipher/createDecryptStream'
import { applyResourceBlob } from '../cloud/resources/applyResourceBlob'
import { RESOURCE_TABLES } from '../cloud/resources/planResources'
import { parseSections } from '../cloud/resources/resourceBlobFormat'
import { withoutTriggers } from '../cloud/resources/withoutTriggers'
import { sha256File } from '../cloud/sha256File'

/**
 * Puts a cloud backup's downloaded files back together as one database at
 * `plainPath`: the church's part must match its hash, then is decrypted;
 * every resource blob must match its own hash, then its rows go back in
 * (triggers and foreign keys left out). Any difference is backup_unreadable.
 */
export async function unpackCloudCopy(
  {
    sealedPath,
    sha256,
    plainPath,
    key,
    keyVersion,
    blobs,
  }: TaskOf<'cloud-unpack'>,
  { report }: TaskProgress,
): Promise<void> {
  report('unpacking')
  if ((await sha256File(sealedPath)) !== sha256) throw unreadable()
  try {
    await pipeline(
      createReadStream(sealedPath),
      createDecryptStream(Buffer.from(key), keyVersion),
      createGunzip(),
      createWriteStream(plainPath),
    )
    const db = new Database(plainPath)
    try {
      withoutTriggers(db, RESOURCE_TABLES, () => {
        for (const [index, { hash, path }] of blobs.entries()) {
          const contents = gunzipSync(readFileSync(path))
          if (createHash('sha256').update(contents).digest('hex') !== hash) {
            throw unreadable()
          }
          applyResourceBlob(db, parseSections(contents))
          report('unpacking', { done: index + 1, total: blobs.length })
        }
      })
    } finally {
      // Its statements finalized: the temp copy is let go now (Windows
      // won't delete an open file).
      db.close(true)
    }
  } catch {
    throw unreadable()
  }
}

const unreadable = () => new CloudBackupError('backup_unreadable', 422)
