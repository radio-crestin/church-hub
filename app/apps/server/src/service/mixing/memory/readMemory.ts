import { listMemoryRows } from './listMemoryRows'
import { listMemorySections } from './listMemorySections'
import { renderMemory } from './renderMemory'
import type { MemorySource, MemoryView } from './types'

/** A memory as the *_get tools return it: the markdown, and its rows and summaries as data. */
export function readMemory(source: MemorySource): MemoryView {
  const rows = listMemoryRows(source.target)
  const { content, summaries } = renderMemory(
    source,
    rows,
    listMemorySections(source.target),
  )
  return {
    scope: source.target.scope,
    key: source.target.key,
    content,
    rows,
    summaries,
  }
}
