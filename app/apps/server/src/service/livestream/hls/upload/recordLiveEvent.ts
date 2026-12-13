import type { HlsUpload } from './types'
import type { LiveEvent } from '../../../live-events'
import type { TextChange } from '../subtitles/types'

/** The text a live event says is on screen from its time on. */
export const textChangeOf = (event: LiveEvent): TextChange => ({
  at: Date.parse(event.occurredAt),
  text: event.content.visible ? event.content.text : '',
})

/**
 * Adds an event to the stream's events.jsonl and its text on screen; its
 * `stream.started` is the stream's 0:00 on YouTube (full.vtt).
 */
export function recordLiveEvent(upload: HlsUpload, event: LiveEvent): void {
  upload.events.push(JSON.stringify(event))
  const change = textChangeOf(event)
  if (event.event === 'stream.started') upload.zeroAt = change.at
  if (upload.textChanges.at(-1)?.text !== change.text) {
    upload.textChanges.push(change)
  }
}
