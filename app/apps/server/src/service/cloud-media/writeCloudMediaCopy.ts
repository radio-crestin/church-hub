import { mkdir, open, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { CloudMediaEntry } from './types'
import { createLogger } from '../../utils/logger'
import { getBackgroundMediaDir } from '../background-media/getBackgroundMediaDir'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'

const logger = createLogger('cloud-media')

/** Copies being written now, by id: one at a time per file. */
const writing = new Set<string>()

export const isWritingCloudMediaCopy = (id: string) => writing.has(id)

/** Where a copy is written before it is checked: hidden, resumable. */
export const cloudMediaPartPath = (id: string) =>
  join(getBackgroundMediaDir(), `.${id}.part`)

/** sha256 (hex) of a whole file. */
async function hashFile(path: string): Promise<string> {
  const hasher = new Bun.CryptoHasher('sha256')
  const reader = Bun.file(path).stream().getReader()
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    hasher.update(read.value)
  }
  return hasher.digest('hex')
}

/**
 * Writes a gallery file's bytes from the church's bucket into this PC's
 * gallery: into its hidden `.part` (after what is there, with `append`),
 * checked against its sha256 and length, then renamed into place. A copy
 * that doesn't match is thrown away. False when another copy of the same
 * file is being written (the stream is then left unread).
 */
export async function writeCloudMediaCopy(
  id: string,
  entry: CloudMediaEntry,
  stream: ReadableStream<Uint8Array>,
  append: boolean,
): Promise<boolean> {
  if (writing.has(id)) return false
  writing.add(id)
  const partPath = cloudMediaPartPath(id)
  try {
    await mkdir(getBackgroundMediaDir(), { recursive: true })
    const file = await open(partPath, append ? 'a' : 'w')
    try {
      const reader = stream.getReader()
      for (
        let read = await reader.read();
        !read.done;
        read = await reader.read()
      ) {
        await file.write(read.value)
      }
    } finally {
      await file.close()
    }
    const size = (await stat(partPath)).size
    if (size !== entry.size || (await hashFile(partPath)) !== entry.hash) {
      await rm(partPath, { force: true })
      throw new Error(`Media ${id} did not match its hash`)
    }
    await rename(partPath, resolveBackgroundMediaPath(id))
    logger.info(`Copied ${id} from the church's storage (${size} bytes)`)
    return true
  } finally {
    writing.delete(id)
  }
}
