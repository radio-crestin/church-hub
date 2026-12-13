import { lowerBound } from './lowerBound'
import type { Vocabulary } from './types'

const byCodeUnits = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Changes a vocabulary's document counts by `changes` (more or fewer
 * documents per word), kept sorted as `lowerBound` searches it: by UTF-16
 * code units. A known word changes in place; the new words go in with one
 * copy of the vocabulary, in runs between them, so the thousands of a first
 * sync cost one pass instead of a splice each.
 */
export function addWordCounts(
  vocabulary: Vocabulary,
  changes: ReadonlyMap<string, number>,
): void {
  const { terms, docCounts } = vocabulary
  const newWords: { word: string; at: number }[] = []
  for (const [word, change] of changes) {
    const at = lowerBound(terms, word)
    if (terms[at] === word) docCounts[at] = (docCounts[at] ?? 0) + change
    else if (change > 0) newWords.push({ word, at })
  }
  if (newWords.length === 0) return

  newWords.sort((a, b) => byCodeUnits(a.word, b.word))
  const termRuns: string[][] = []
  const countRuns: number[][] = []
  let from = 0
  for (const { word, at } of newWords) {
    termRuns.push(terms.slice(from, at), [word])
    countRuns.push(docCounts.slice(from, at), [changes.get(word) ?? 0])
    from = at
  }
  termRuns.push(terms.slice(from))
  countRuns.push(docCounts.slice(from))
  vocabulary.terms = termRuns.flat()
  vocabulary.docCounts = countRuns.flat()
}
