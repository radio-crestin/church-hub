/**
 * Counts how many of the documents (each given as its words) hold each
 * word, into `counts`: a word counts once per document, `by` each (-1 for
 * documents leaving the index).
 */
export function countDocumentWords(
  counts: Map<string, number>,
  documents: readonly string[][],
  by: number,
): void {
  for (const words of documents) {
    for (const word of new Set(words)) {
      counts.set(word, (counts.get(word) ?? 0) + by)
    }
  }
}
