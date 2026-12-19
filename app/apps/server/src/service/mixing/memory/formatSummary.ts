import { GENERATED_MARK, NOTES_MARK, NOTHING_YET } from './memoryText'
import type { MemorySummary } from './types'

/** A summary section's body: its mark, its text, then the notes under NOTES_MARK. */
export function formatSummary(
  summary: MemorySummary,
  dataHash: string | null,
): string {
  const mark =
    summary.kind === 'edited'
      ? `<!-- Edited by the user on ${summary.editedOn}: kept as written${summary.stale ? '; the data has changed since' : ''}. Data ${dataHash} -->`
      : GENERATED_MARK
  const notes = summary.notes.trim()
  return [
    mark,
    '',
    summary.text.trim() || NOTHING_YET,
    '',
    NOTES_MARK,
    ...(notes ? ['', notes] : []),
  ].join('\n')
}
