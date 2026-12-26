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

/** How a vocabulary's index changed since the last search used it. */
interface PendingChanges {
  documents: number
  wordCounts: Map<string, number>
}

const noChanges = (): PendingChanges => ({
  documents: 0,
  wordCounts: new Map(),
})

const pendingChanges = new Map<string, PendingChanges>()

/** Changed words kept for the next search; more are applied at once, a few milliseconds' work. */
const MAX_PENDING_WORDS = 4000

/** A vocabulary being read in slices, the last word read so far, and what changed before it. */
interface Loading {
  done: Promise<void>
  readUpTo: string
  pending: PendingChanges
}

const loading = new Map<string, Loading>()

/** How long a search waits for a renewed vocabulary before it uses the one before. */
const RENEWED_WITHIN_MS = 150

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
 * browser's server, its live sync included. Loaded already: at once, or a
 * moment later when it is being renewed (`renewVocabulary`).
 */
export async function loadVocabularyInSlices(ftsTable: string): Promise<void> {
  const running = loading.get(ftsTable)
  if (!vocabularies.has(ftsTable)) {
    return (running ?? startLoading(ftsTable)).done
  }
  if (!running) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const enough = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, RENEWED_WITHIN_MS)
  })
  await Promise.race([running.done, enough])
  clearTimeout(timer)
}

/**
 * Reads a table's vocabulary again after its whole index changed, in
 * slices. Until it is read, searches go on with the one before: on a large
 * library, each would otherwise wait up to seconds while other work runs.
 */
export function renewVocabulary(ftsTable: string): Promise<void> {
  return startLoading(ftsTable).done
}

function startLoading(ftsTable: string): Loading {
  const load: Loading = {
    done: Promise.resolve(),
    readUpTo: '',
    pending: noChanges(),
  }
  loading.set(ftsTable, load)
  const start = performance.now()
  // Dropped or renewed again meanwhile: this one is stale.
  const isCurrent = () => loading.get(ftsTable) === load
  load.done = readVocabularyInSlices(ftsTable, (lastTerm) => {
    load.readUpTo = lastTerm
  })
    .then((vocabulary) => {
      if (!isCurrent()) return
      vocabularies.set(ftsTable, vocabulary)
      pendingChanges.set(ftsTable, load.pending)
      logger.info(
        `${ftsTable}: ${vocabulary.terms.length} words loaded in slices in ${(performance.now() - start).toFixed(0)}ms`,
      )
    })
    .catch((error) => {
      // The search reads it whole instead (getVocabulary).
      logger.warning(`${ftsTable}: vocabulary not loaded in slices: ${error}`)
      if (isCurrent()) resetVocabulary(ftsTable)
    })
    .finally(() => {
      if (isCurrent()) loading.delete(ftsTable)
    })
  return load
}

/** Drops a table's vocabulary after a rebuild; the next search reloads it. */
export function resetVocabulary(ftsTable: string): void {
  vocabularies.delete(ftsTable)
  loading.delete(ftsTable)
  pendingChanges.delete(ftsTable)
}

/** Whether a table's vocabulary is in memory (a search has used it), or being read. */
export function isVocabularyLoaded(ftsTable: string): boolean {
  return vocabularies.has(ftsTable) || loading.has(ftsTable)
}

/**
 * Keeps a loaded vocabulary in step with its index when documents are
 * replaced, each given as its words: the rows taken out (`removed`) and put
 * in (`added`). So a song saved or synced a moment ago is found with a typo
 * without reloading the whole vocabulary. Only counted here: a pass over the
 * vocabulary applies them all, at the next search or once MAX_PENDING_WORDS
 * wait, so a first sync indexing a library slice by slice pays few passes
 * and leaves the next search no long one. A word no document holds anymore
 * stays, at 0: it only costs a lookup that matches nothing. While a
 * vocabulary loads in slices, only the words already read are counted (the
 * slices to come read the rest as they are then), and the documents not at
 * all (counted as it ends).
 */
export function updateVocabulary(
  ftsTable: string,
  removed: readonly string[][],
  added: readonly string[][],
): void {
  const vocabulary = vocabularies.get(ftsTable)
  if (vocabulary) {
    const pending = pendingChanges.get(ftsTable) ?? noChanges()
    pendingChanges.set(ftsTable, pending)
    pending.documents += added.length - removed.length
    countDocumentWords(pending.wordCounts, removed, -1)
    countDocumentWords(pending.wordCounts, added, 1)
    if (pending.wordCounts.size > MAX_PENDING_WORDS) {
      applyPendingChanges(ftsTable, vocabulary)
    }
  }
  const load = loading.get(ftsTable)
  if (!load) return
  const { wordCounts } = load.pending
  const changes = new Map<string, number>()
  countDocumentWords(changes, removed, -1)
  countDocumentWords(changes, added, 1)
  for (const [word, change] of changes) {
    if (word > load.readUpTo) continue
    wordCounts.set(word, (wordCounts.get(word) ?? 0) + change)
  }
}

function applyPendingChanges(ftsTable: string, vocabulary: Vocabulary): void {
  const pending = pendingChanges.get(ftsTable)
  if (!pending) return
  pendingChanges.delete(ftsTable)
  vocabulary.documentCount += pending.documents
  addWordCounts(vocabulary, pending.wordCounts)
}
