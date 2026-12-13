import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import type { HlsUpload } from './types'

/** The local metadata/events.jsonl of a stream's folder. */
export const eventsPathOf = (localDir: string) =>
  join(localDir, 'metadata', 'events.jsonl')

export const eventsBody = (events: string[]) =>
  events.map((line) => `${line}\n`).join('')

/**
 * Writes the copy of events.jsonl kept here, with every event so far: what
 * a restart picks up again.
 */
export async function saveEvents(upload: HlsUpload): Promise<void> {
  const count = upload.events.length
  const path = eventsPathOf(upload.session.localDir)
  await mkdir(join(upload.session.localDir, 'metadata'), { recursive: true })
  await Bun.write(path, eventsBody(upload.events.slice(0, count)))
  upload.eventsSaved = count
  upload.eventsSavedAt = Date.now()
}
