import type { TFunction } from 'i18next'

import type { RecordingNote } from '../types'

/** What the recording's next marker says: "Marker 1", "Marker 2"…, the first not taken in it. */
export function nextMarkerText(notes: RecordingNote[], t: TFunction): string {
  const taken = new Set(notes.flatMap((note) => [note.text, note.marker?.name]))
  let number = 1
  while (taken.has(t('mixing:changes.markerName', { number }))) number += 1
  return t('mixing:changes.markerName', { number })
}
