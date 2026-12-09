import { mkdir, open, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

import type { CloudMediaEntry } from './types'
import { createLogger } from '../../utils/logger'
import { getBackgroundMediaDir } from '../background-media/getBackgroundMediaDir'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'

const logger = createLogger('cloud-media')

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
 * Copies a file from the church's bucket into this PC's gallery, for
 * presenting it offline: into a hidden `.part` (a later run resumes it
 * with Range), checked against its sha256 and length, then renamed into
 * place. A copy that doesn't match is thrown away.
 */
export async function downloadCloudMedia(
  id: string,
  entry: CloudMediaEntry,
  url: string,
): Promise<void> {
  const finalPath = resolveBackgroundMediaPath(id)
  const partPath = join(getBackgroundMediaDir(), `.${id}.part`)
  await mkdir(getBackgroundMediaDir(), { recursive: true })
  const have = (await stat(partPath).catch(() => null))?.size ?? 0
  const response = await fetch(url, {
    headers: have > 0 && have < entry.size ? { Range: `bytes=${have}-` } : {},
  })
  if (!response.ok || !response.body) {
    throw new Error(`Media download failed: ${response.status}`)
  }
  const file = await open(partPath, response.status === 206 ? 'a' : 'w')
  try {
    const reader = response.body.getReader()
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
  await rename(partPath, finalPath)
  logger.info(`Copied ${id} from the church's storage (${size} bytes)`)
}
