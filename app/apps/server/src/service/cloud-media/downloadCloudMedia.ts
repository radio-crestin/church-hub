import { stat } from 'node:fs/promises'

import { cloudMediaPartPath, isWritingCloudMediaCopy } from './cloudMediaCopy'
import type { CloudMediaEntry } from './types'
import { writeCloudMediaCopy } from './writeCloudMediaCopy'

/**
 * Copies a file from the church's bucket into this PC's gallery, for
 * presenting it offline, resuming a copy left half done (Range); nothing
 * when it is being copied already (writeCloudMediaCopy checks it).
 */
export async function downloadCloudMedia(
  id: string,
  entry: CloudMediaEntry,
  url: string,
): Promise<void> {
  if (isWritingCloudMediaCopy(id)) return
  const have = (await stat(cloudMediaPartPath(id)).catch(() => null))?.size ?? 0
  const response = await fetch(url, {
    headers: have > 0 && have < entry.size ? { Range: `bytes=${have}-` } : {},
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`Media download failed: ${response.status}`)
  }
  await writeCloudMediaCopy(id, entry, response.body, response.status === 206)
}
