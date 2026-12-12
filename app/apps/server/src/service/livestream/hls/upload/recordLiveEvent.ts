import type { HlsUpload } from './types'
import type { LiveEvent } from '../../../live-events'

/** Adds an event to the stream's events.jsonl and its text on screen. */
export function recordLiveEvent(upload: HlsUpload, event: LiveEvent): void {
  upload.events.push(JSON.stringify(event))
  const text = event.content.visible ? event.content.text : ''
  if (upload.textChanges.at(-1)?.text !== text) {
    upload.textChanges.push({ at: Date.parse(event.occurredAt), text })
  }
}
