import type { TFunction } from 'i18next'

import type { RecordingNote } from '../types'

/** A note in one line; a marker's has its name first ("Sermon · the lectern mic rang"). */
export function noteLine(
  { marker, text }: RecordingNote,
  t: TFunction,
): string {
  if (!marker) return text
  return [marker.name || t('changes.marker'), text].filter(Boolean).join(' · ')
}
