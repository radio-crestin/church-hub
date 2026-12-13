import { HLS_HEADERS } from './headers'
import { eventsBody } from './saveEvents'
import type { HlsUpload } from './types'

/** Writes the bucket's metadata/events.jsonl whole (S3 can't append). */
export async function uploadEvents(upload: HlsUpload): Promise<void> {
  const count = upload.events.length
  await upload.bucket.write(
    'metadata/events.jsonl',
    eventsBody(upload.events.slice(0, count)),
    HLS_HEADERS.events,
  )
  upload.eventsUploaded = count
  upload.eventsUploadedAt = Date.now()
}
