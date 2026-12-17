import { addWordCounts } from './addWordCounts'
import { countDocumentWords } from './countDocumentWords'
import { loadVocabulary } from './loadVocabulary'
import { readVocabularyInSlices } from './readVocabularyInSlices'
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

/** A vocabulary being read in slices, and the last word read so far. */
interface Loading {
  done: Promise<void>
  readUpTo: string
}

const loading = new Map<string, Loading>()

export function getVocabulary(ftsTable: string): Vocabulary {
  let vocabulary = vocabularies.get(ftsTable)
  if (!vocabulary) {
    // Read whole now: what a load in slices counted meanwhile is read too.
    loading.delete(ftsTable)
    pendingChanges.delete(ftsTable)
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

/**
 * Loads a table's vocabulary a slice of words at a time, letting other
 * work run between slices (`readVocabularyInSlices`): a search awaits it
 * before it runs, so a large library's first search never holds up a
 * browser's server, its live sync included. Loaded already: at once.
 */
export function loadVocabularyInSlices(ftsTable: string): Promise<void> {
  if (vocabularies.has(ftsTable)) return Promise.resolve()
  const running = loading.get(ftsTable)
  if (running) return running.done
  const load: Loading = { done: Promise.resolve(), readUpTo: '' }
  const start = performance.now()
  load.done = readVocabularyInSlices(ftsTable, (lastTerm) => {
    load.readUpTo = lastTerm
  })
    .then((vocabulary) => {
      // Reset (a rebuild) or read whole meanwhile: this one is stale.
      if (loading.get(ftsTable) !== load) return
      vocabularies.set(ftsTable, vocabulary)
      logger.info(
        `${ftsTable}: ${vocabulary.terms.length} words loaded in slices in ${(performance.now() - start).toFixed(0)}ms`,
      )
    })
    .catch((error) => {
      // The search reads it whole instead (getVocabulary).
      logger.warning(`${ftsTable}: vocabulary not loaded in slices: ${error}`)
      if (loading.get(ftsTable) === load) pendingChanges.delete(ftsTable)
    })
    .finally(() => {
      if (loading.get(ftsTable) === load) loading.delete(ftsTable)
    })
  loading.set(ftsTable, load)
  return load.done
}

/** Drops a table's vocabulary after a rebuild; the next search reloads it. */
export function resetVocabulary(ftsTable: string): void {
  vocabularies.delete(ftsTable)
  loading.delete(ftsTable)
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
 * lookup that matches nothing. While a vocabulary loads in slices, only
 * the words already read are counted (the slices to come read the rest as
 * they are then), and the documents not at all (counted as it ends).
 */
export function updateVocabulary(
  ftsTable: string,
  removed: readonly string[][],
  added: readonly string[][],
): void {
  const load = loading.get(ftsTable)
  if (!vocabularies.has(ftsTable) && !load) return
  let pending = pendingChanges.get(ftsTable)
  if (!pending) {
    pending = { documents: 0, wordCounts: new Map() }
    pendingChanges.set(ftsTable, pending)
  }
  if (!load) {
    pending.documents += added.length - removed.length
    countDocumentWords(pending.wordCounts, removed, -1)
    countDocumentWords(pending.wordCounts, added, 1)
    return
  }
  const changes = new Map<string, number>()
  countDocumentWords(changes, removed, -1)
  countDocumentWords(changes, added, 1)
  for (const [word, change] of changes) {
    if (word > load.readUpTo) continue
    pending.wordCounts.set(word, (pending.wordCounts.get(word) ?? 0) + change)
  }
}

function applyPendingChanges(ftsTable: string, vocabulary: Vocabulary): void {
  const pending = pendingChanges.get(ftsTable)
  if (!pending) return
  pendingChanges.delete(ftsTable)
  vocabulary.documentCount += pending.documents
  addWordCounts(vocabulary, pending.wordCounts)
}
