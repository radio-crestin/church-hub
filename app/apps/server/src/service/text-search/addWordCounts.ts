import { lowerBound } from './lowerBound'
import type { Vocabulary } from './types'

/**
 * Changes a vocabulary's document counts by `changes` (more or fewer
 * documents per word), kept sorted as `lowerBound` searches it: by UTF-16
 * code units, `sort`'s own order. A known word changes in place; the new
 * words go in with one copy of the vocabulary, so the thousands of a first
 * sync cost one pass instead of a splice each.
 */
export function addWordCounts(
  vocabulary: Vocabulary,
  changes: ReadonlyMap<string, number>,
): void {
  const { terms, docCounts } = vocabulary
  const newWords: { word: string; at: number }[] = []
  let at = 0
  for (const word of [...changes.keys()].sort()) {
    const change = changes.get(word) ?? 0
    at = lowerBound(terms, word, at)
    if (terms[at] === word) docCounts[at] = (docCounts[at] ?? 0) + change
    else if (change > 0) newWords.push({ word, at })
  }
  if (newWords.length === 0) return

  const moreTerms: string[] = []
  const moreCounts: number[] = []
  let from = 0
  const copyUpTo = (end: number) => {
    for (; from < end; from++) {
      moreTerms.push(terms[from] as string)
      moreCounts.push(docCounts[from] as number)
    }
  }
  for (const { word, at } of newWords) {
    copyUpTo(at)
    moreTerms.push(word)
    moreCounts.push(changes.get(word) ?? 0)
  }
  copyUpTo(terms.length)
  vocabulary.terms = moreTerms
  vocabulary.docCounts = moreCounts
}
