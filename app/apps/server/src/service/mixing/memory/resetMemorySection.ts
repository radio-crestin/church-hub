import { deleteMemorySections } from './deleteMemorySections'
import { listMemorySections } from './listMemorySections'
import { memoryChanged } from './memoryChanged'
import type { MemorySource } from './types'
import { upsertMemorySection } from './upsertMemorySection'
import { MixingInputError } from '../console/mixingErrors'

/** Puts a summary section a person edited back to the data (their notes under it stay). */
export function resetMemorySection(
  source: MemorySource,
  heading: string,
): void {
  const headings = source.sections().map((section) => section.heading)
  if (!headings.includes(heading)) {
    throw new MixingInputError(
      `No summary section "${heading}"${headings.length > 0 ? `: ${headings.map((h) => `"${h}"`).join(', ')}` : ' in this memory'}`,
    )
  }
  const stored = listMemorySections(source.target).find(
    (s) => s.kind === 'summary' && s.heading === heading,
  )
  if (stored?.notes) {
    upsertMemorySection(source.target, {
      ...stored,
      text: null,
      editedOn: null,
      dataHash: null,
    })
  } else {
    deleteMemorySections(source.target, [heading])
  }
  memoryChanged(source.target, true)
}
