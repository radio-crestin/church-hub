import { formatSummary } from './formatSummary'
import { ROW_HEADINGS, ROW_INTROS, ROW_SECTIONS } from './memoryText'
import { summaryNow } from './summaryNow'
import type {
  MemoryRow,
  MemorySource,
  MemorySummary,
  StoredSection,
} from './types'

/**
 * A memory as markdown, the way AI Mixing's MEMORY.md reads: the header, the
 * summary sections (the data's text, or a person's), the sections people
 * wrote, then Pinned, Observations and History with their rows.
 */
export function renderMemory(
  source: MemorySource,
  rows: MemoryRow[],
  stored: StoredSection[],
): { content: string; summaries: MemorySummary[] } {
  const summaries = source.sections().map((section) =>
    summaryNow(
      section,
      stored.find((s) => s.kind === 'summary' && s.heading === section.heading),
    ),
  )
  const summaryBlocks = summaries.map((summary) => {
    const hash =
      stored.find((s) => s.heading === summary.heading)?.dataHash ?? null
    return `## ${summary.heading}\n${formatSummary(summary, hash)}`
  })
  const written = stored
    .filter((s) => s.kind === 'written')
    .map((s) => `## ${s.heading}\n${s.text ?? ''}`.trimEnd())
  const rowBlocks = ROW_SECTIONS.map((section) => {
    const lines = rows
      .filter((row) => row.section === section)
      .map((row) => row.line)
    return `## ${ROW_HEADINGS[section]}\n${[ROW_INTROS[section], '', ...lines].join('\n').trimEnd()}`
  })
  const content = `${[
    `# ${source.title}`,
    `What it is: ${source.what}\nWhen to open it: ${source.when}`,
    ...summaryBlocks,
    ...written,
    ...rowBlocks,
  ].join('\n\n')}\n`
  return { content, summaries }
}
