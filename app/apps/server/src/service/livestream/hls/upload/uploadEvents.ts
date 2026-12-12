import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { HLS_HEADERS } from './headers'
import type { HlsUpload } from './types'

/**
 * Writes metadata/events.jsonl whole (S3 can't append), here and in the
 * bucket, with every event recorded so far.
 */
export async function uploadEvents(upload: HlsUpload): Promise<void> {
  const count = upload.events.length
  const body = upload.events
    .slice(0, count)
    .map((line) => `${line}\n`)
    .join('')
  const folder = join(upload.session.localDir, 'metadata')
  await mkdir(folder, { recursive: true })
  await Bun.write(join(folder, 'events.jsonl'), body)
  await upload.bucket.write('metadata/events.jsonl', body, HLS_HEADERS.events)
  upload.eventsUploaded = count
  upload.eventsUploadedAt = Date.now()
}
