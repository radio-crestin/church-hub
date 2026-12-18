import { adoptRowLine } from './adoptRowLine'
import { adoptSections } from './adoptSections'
import { authorNames } from './authorNames'
import { deleteMemoryRows } from './deleteMemoryRows'
import { deleteMemorySections } from './deleteMemorySections'
import { listMemoryRows } from './listMemoryRows'
import { listMemorySections } from './listMemorySections'
import { memoryChanged } from './memoryChanged'
import { ROW_HEADINGS, ROW_SECTIONS } from './memoryText'
import { parseSections } from './parseSections'
import { renderMemory } from './renderMemory'
import { rowKey } from './rowKey'
import { sectionLines } from './sectionLines'
import { todayDate } from './todayDate'
import type { MemorySource, RowInput } from './types'
import { upsertMemoryRow } from './upsertMemoryRow'
import { upsertMemorySection } from './upsertMemorySection'
import { upsertRemovedKeys } from './upsertRemovedKeys'
import { getDatabase } from '../../../db'

/**
 * A person saved the whole memory (its markdown): rows they removed no agent
 * adds again, rows they changed count as theirs, summary text they changed
 * sticks until memory_reset_section, and their own sections are kept.
 */
export function saveMemoryAsUser(source: MemorySource, content: string): void {
  const { target } = source
  getDatabase().transaction(() => {
    const rows = listMemoryRows(target)
    const stored = listMemorySections(target)
    const shown = renderMemory(source, rows, stored).summaries
    const names = authorNames(rows)
    const today = todayDate()
    const { sections } = parseSections(content)
    const unused = [...rows]
    let position = 1
    const kept: RowInput[] = ROW_SECTIONS.flatMap((section) => {
      const body =
        sections.find((s) => s.heading === ROW_HEADINGS[section])?.body ?? ''
      return sectionLines(body, section).map((line) => ({
        ...adoptRowLine(line, unused, names, today),
        section,
        position: position++,
      }))
    })
    const keys = new Set(kept.map((row) => rowKey(row.text, names)))
    upsertRemovedKeys(
      target,
      rows
        .map((row) => rowKey(row.text, names))
        .filter((key) => !keys.has(key)),
    )
    deleteMemoryRows(unused.map((row) => row.id))
    for (const row of kept) upsertMemoryRow(target, row)
    deleteMemorySections(
      target,
      stored.map((s) => s.heading),
    )
    for (const section of adoptSections(
      sections,
      source.sections(),
      shown,
      today,
    )) {
      upsertMemorySection(target, section)
    }
  })
  memoryChanged(target, true)
}
