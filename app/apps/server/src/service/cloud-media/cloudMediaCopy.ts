import type { FileHandle } from 'node:fs/promises'
import { mkdir, open, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { CloudMediaEntry } from './types'
import { createLogger } from '../../utils/logger'
import { getBackgroundMediaDir } from '../background-media/getBackgroundMediaDir'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'

const logger = createLogger('cloud-media')

/** Copies being written now, by id: one writer per file. */
const writing = new Set<string>()

export const isWritingCloudMediaCopy = (id: string) => writing.has(id)

/** Where a copy is written before it is checked: hidden, resumable. */
export const cloudMediaPartPath = (id: string) =>
  join(getBackgroundMediaDir(), `.${id}.part`)

/** A copy being written: its chunks in order, then checked, or given up. */
export interface CloudMediaCopy {
  write(chunk: Uint8Array): Promise<void>
  /** Checks it against its sha256 and length and puts it in the gallery. */
  finish(entry: CloudMediaEntry): Promise<void>
  /** Stops; what was written stays in `.part`, to resume or redo. */
  abort(): Promise<void>
}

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
 * Starts writing a gallery file's copy from the church's bucket into its
 * hidden `.part` (after what is there, with `append`): null when another
 * copy of it is being written, so a file has one writer at a time. The
 * claim is taken at once and let go once the copy is in the gallery (or
 * found wrong), or given up; the file opens with the first chunk.
 */
export function claimCloudMediaCopy(
  id: string,
  append: boolean,
): CloudMediaCopy | null {
  if (writing.has(id)) return null
  writing.add(id)
  const partPath = cloudMediaPartPath(id)
  let file: Promise<FileHandle> | null = null
  const opened = () => {
    file ??= mkdir(getBackgroundMediaDir(), { recursive: true }).then(() =>
      open(partPath, append ? 'a' : 'w'),
    )
    return file
  }
  const release = async () => {
    if (!writing.delete(id)) return
    if (file) await (await file.catch(() => null))?.close()
  }
  return {
    async write(chunk) {
      await (await opened()).write(chunk)
    },
    // The claim is held until the copy is checked and in the gallery: let
    // go sooner, a request meanwhile would start a second writer over the
    // `.part` being checked.
    async finish(entry) {
      try {
        await (await opened()).close()
        const size = (await stat(partPath)).size
        if (size !== entry.size || (await hashFile(partPath)) !== entry.hash) {
          await rm(partPath, { force: true })
          throw new Error(`Media ${id} did not match its hash`)
        }
        await rename(partPath, resolveBackgroundMediaPath(id))
        logger.info(`Copied ${id} from the church's storage (${size} bytes)`)
      } finally {
        writing.delete(id)
      }
    },
    abort: release,
  }
}
