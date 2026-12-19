import { NOTHING_YET, ROW_HEADINGS } from './memoryText'
import { parseSummary } from './parseSummary'
import { sameText } from './sameText'
import { textHash } from './textHash'
import type { GeneratedSection, MemorySummary, StoredSection } from './types'

/**
 * The sections a person saved besides rows: a summary whose text differs
 * from the data (and from what it showed) becomes theirs, kept as written; an
 * edited one stays edited; their notes under each are kept; any other
 * section is theirs as written. A summary left out goes back to the data.
 */
export function adoptSections(
  saved: GeneratedSection[],
  generated: GeneratedSection[],
  shown: MemorySummary[],
  today: string,
): StoredSection[] {
  const summaries = generated.flatMap((data, position): StoredSection[] => {
    const section = saved.find((s) => s.heading === data.heading)
    if (!section) return []
    const mine = parseSummary(section.body)
    const base = {
      heading: data.heading,
      kind: 'summary' as const,
      notes: mine.notes,
      position,
    }
    if (mine.kind === 'edited') {
      return [
        {
          ...base,
          text: mine.text,
          editedOn: mine.editedOn ?? today,
          dataHash: mine.dataHash ?? null,
        },
      ]
    }
    const dataText = data.body.trim() || NOTHING_YET
    const was = shown.find((s) => s.heading === data.heading)?.text
    const unchanged = [dataText, was].some(
      (text) => text !== undefined && sameText(text, mine.text),
    )
    if (!unchanged)
      return [
        {
          ...base,
          text: mine.text,
          editedOn: today,
          dataHash: textHash(dataText),
        },
      ]
    return mine.notes
      ? [{ ...base, text: null, editedOn: null, dataHash: null }]
      : []
  })
  const taken = new Set([
    ...generated.map((s) => s.heading),
    ...Object.values(ROW_HEADINGS),
  ])
  const written = saved
    .filter((s) => !taken.has(s.heading))
    .map(
      (s, i): StoredSection => ({
        heading: s.heading,
        kind: 'written',
        text: s.body,
        notes: '',
        editedOn: null,
        dataHash: null,
        position: generated.length + i,
      }),
    )
  return [...summaries, ...written]
}
