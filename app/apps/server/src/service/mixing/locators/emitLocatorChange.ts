import type { mixingLocators } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

/** Tells the pages a marker changed: Changes, and Recordings when a recording's notes show it. */
export function emitLocatorChange({
  recordingId,
}: Pick<typeof mixingLocators.$inferSelect, 'recordingId'>): void {
  emitMixingEvent({ type: 'locators' })
  if (recordingId) emitMixingEvent({ type: 'recordings' })
}
