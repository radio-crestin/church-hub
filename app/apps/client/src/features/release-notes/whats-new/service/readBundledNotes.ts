import type { WrittenNotes } from '../../types'

/**
 * A version's written notes as they came with this build, so the list shows
 * without internet; null for a version written after it.
 */
export async function readBundledNotes(
  version: string,
): Promise<WrittenNotes | null> {
  const { default: notes } = await import('../../written-notes.json')
  return (notes as Record<string, WrittenNotes>)[version] ?? null
}
