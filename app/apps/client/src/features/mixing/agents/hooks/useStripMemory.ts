import { useMemory } from './useMemory'
import type { MemoryRow } from '../memoryTypes'
import { rowMentions } from '../utils/rowMentions'

/** What the console's memory says about the strip named `name` ("Lead Vox"). */
export function useStripMemory(name: string): MemoryRow[] {
  const memory = useMemory('device')
  return (
    memory.data?.rows.filter(
      (row) => row.section !== 'history' && rowMentions(row.text, name),
    ) ?? []
  )
}
