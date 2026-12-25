import type { Vocabulary } from './types'
import { getRawDatabase } from '../../db'

/** Words read in one go: about 10 ms in a library of 27,000 songs. */
const WORDS_PER_SLICE = 1000

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Reads every word of an FTS5 index with its document count, like
 * `loadVocabulary`, a slice of words at a time in their order, letting the
 * work waiting meanwhile run between slices: a browser's server reads a
 * church's 60,000 words in one worker with its live sync, which a single
 * read held up for seconds. `onSlice` hears the last word read so far.
 * Each slice reads the connection open then (a first sync moves the
 * database into memory and back). Its table is there until the last slice:
 * making and dropping one has every other statement prepared again.
 */
export async function readVocabularyInSlices(
  ftsTable: string,
  onSlice: (lastTerm: string) => void,
): Promise<Vocabulary> {
  const vocabTable = `temp.${ftsTable}_vocab_slice`
  const readSlice = (after: string) => {
    const db = getRawDatabase()
    db.run(
      `CREATE VIRTUAL TABLE IF NOT EXISTS ${vocabTable} USING fts5vocab(main, ${ftsTable}, row)`,
    )
    return db
      .query<{ term: string; doc: number }, [string]>(
        `SELECT term, doc FROM ${vocabTable} WHERE term > ? ORDER BY term LIMIT ${WORDS_PER_SLICE}`,
      )
      .all(after)
  }

  const rows: { term: string; doc: number }[] = []
  try {
    for (let after = ''; ; ) {
      const slice = readSlice(after)
      for (const row of slice) rows.push(row)
      const last = slice.at(-1)
      if (!last || slice.length < WORDS_PER_SLICE) break
      after = last.term
      onSlice(after)
      await nextTask()
    }
  } finally {
    // A rebuild that makes the index anew starts clean.
    getRawDatabase().run(`DROP TABLE IF EXISTS ${vocabTable}`)
  }
  rows.sort((a, b) => (a.term < b.term ? -1 : a.term > b.term ? 1 : 0))
  // Its rows' sizes, not its rows: those are read whole to be counted.
  const documentCount =
    getRawDatabase()
      .query<{ c: number }, []>(`SELECT COUNT(*) AS c FROM ${ftsTable}_docsize`)
      .get()?.c ?? 0
  return {
    terms: rows.map((row) => row.term),
    docCounts: rows.map((row) => row.doc),
    documentCount,
  }
}
