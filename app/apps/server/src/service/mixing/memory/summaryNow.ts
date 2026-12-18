import { NOTHING_YET } from './memoryText'
import { textHash } from './textHash'
import type { GeneratedSection, MemorySummary, StoredSection } from './types'

/** A summary section as it shows now: the data's text, unless a person edited it (then theirs, stale when the data moved on). */
export function summaryNow(
  generated: GeneratedSection,
  stored: StoredSection | undefined,
): MemorySummary {
  const dataText = generated.body.trim() || NOTHING_YET
  const notes = stored?.notes ?? ''
  if (stored?.text == null) {
    return {
      heading: generated.heading,
      kind: 'generated',
      text: dataText,
      notes,
      editedOn: null,
      stale: false,
    }
  }
  return {
    heading: generated.heading,
    kind: 'edited',
    text: stored.text,
    notes,
    editedOn: stored.editedOn,
    stale: stored.dataHash !== textHash(dataText),
  }
}
