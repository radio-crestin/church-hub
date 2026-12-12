import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { getBackgroundMediaDir } from '../background-media/getBackgroundMediaDir'

/**
 * Gallery files deleted on this PC while the church's storage was out of
 * reach: sent on the next media sync (syncCloudMedia), and meanwhile kept
 * out of the gallery so its copy in the bucket doesn't come back. A file
 * of this PC's own, next to the media (never synced; none in the browser:
 * worker/shims).
 */
const pendingFile = () => join(getBackgroundMediaDir(), '.pending-deletes.json')

export async function readPendingMediaDeletes(): Promise<string[]> {
  const text = await readFile(pendingFile(), 'utf8').catch(() => '[]')
  const ids = JSON.parse(text) as unknown
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
}

async function writePending(ids: string[]): Promise<void> {
  await mkdir(getBackgroundMediaDir(), { recursive: true })
  await writeFile(pendingFile(), JSON.stringify(ids))
}

export async function addPendingMediaDelete(id: string): Promise<void> {
  const ids = await readPendingMediaDeletes()
  if (!ids.includes(id)) await writePending([...ids, id])
}

export async function removePendingMediaDelete(id: string): Promise<void> {
  const ids = await readPendingMediaDeletes()
  await writePending(ids.filter((pending) => pending !== id))
}
