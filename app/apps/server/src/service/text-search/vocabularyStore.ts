import { addWordCounts } from './addWordCounts'
import { countDocumentWords } from './countDocumentWords'
import { loadVocabulary } from './loadVocabulary'
import type { Vocabulary } from './types'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'

const logger = createLogger('text-search:vocabulary')

/** The vocabulary of each FTS table, loaded on first use and kept in memory. */
const vocabularies = new Map<string, Vocabulary>()

/** How a loaded vocabulary's index changed since the last search used it. */
interface PendingChanges {
  documents: number
  wordCounts: Map<string, number>
}

const pendingChanges = new Map<string, PendingChanges>()

export function getVocabulary(ftsTable: string): Vocabulary {
  let vocabulary = vocabularies.get(ftsTable)
  if (!vocabulary) {
    const start = performance.now()
    vocabulary = loadVocabulary(getRawDatabase(), ftsTable)
    vocabularies.set(ftsTable, vocabulary)
    logger.info(
      `${ftsTable}: ${vocabulary.terms.length} words loaded in ${(performance.now() - start).toFixed(0)}ms`,
    )
  }
  applyPendingChanges(ftsTable, vocabulary)
  return vocabulary
}

/** Drops a table's vocabulary after a rebuild; the next search reloads it. */
export function resetVocabulary(ftsTable: string): void {
  vocabularies.delete(ftsTable)
  pendingChanges.delete(ftsTable)
}

/** Whether a table's vocabulary is in memory (a search has used it). */
export function isVocabularyLoaded(ftsTable: string): boolean {
  return vocabularies.has(ftsTable)
}

/**
 * Keeps a loaded vocabulary in step with its index when documents are
 * replaced, each given as its words: the rows taken out (`removed`) and put
 * in (`added`). So a song saved or synced a moment ago is found with a typo
 * without reloading the whole vocabulary. Only counted here: the next search
 * applies every change since the last one in a single pass, so a first sync
 * indexing a library slice by slice pays one pass per search, not one per
 * slice. A word no document holds anymore stays, at 0: it only costs a
 * lookup that matches nothing.
 */
export function updateVocabulary(
  ftsTable: string,
  removed: readonly string[][],
  added: readonly string[][],
): void {
  if (!vocabularies.has(ftsTable)) return
  let pending = pendingChanges.get(ftsTable)
  if (!pending) {
    pending = { documents: 0, wordCounts: new Map() }
    pendingChanges.set(ftsTable, pending)
  }
  pending.documents += added.length - removed.length
  countDocumentWords(pending.wordCounts, removed, -1)
  countDocumentWords(pending.wordCounts, added, 1)
}

function applyPendingChanges(ftsTable: string, vocabulary: Vocabulary): void {
  const pending = pendingChanges.get(ftsTable)
  if (!pending) return
  pendingChanges.delete(ftsTable)
  vocabulary.documentCount += pending.documents
  addWordCounts(vocabulary, pending.wordCounts)
}
