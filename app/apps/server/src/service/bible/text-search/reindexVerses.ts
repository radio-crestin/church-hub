import { indexVersesInPieces } from './indexVersesInPieces'
import { VERSES_FTS_TABLE } from './verseSearchState'
import { getRawDatabase } from '../../../db'
import type { HeavyWork } from '../../heavy-work/types'

const NEXT_TABLE = `${VERSES_FTS_TABLE}_next`
/** Bibles added or deleted meanwhile: the index is begun again, at most this often. */
const TRIES = 3

/** The verses there are: the same as long as no Bible is added or deleted. */
const versesNow = () =>
  JSON.stringify(
    getRawDatabase()
      .query('SELECT COUNT(*), MAX(id), SUM(id) FROM bible_verses')
      .values(),
  )

function makeNextTable(): string {
  const db = getRawDatabase()
  db.run(`DROP TABLE IF EXISTS ${NEXT_TABLE}`)
  // The tokenizer of db/fts.ts: accents don't count.
  db.run(`CREATE VIRTUAL TABLE ${NEXT_TABLE} USING fts5(
    text, content=bible_verses, content_rowid=id,
    tokenize='unicode61 remove_diacritics 2')`)
  return versesNow()
}

/** Puts the new index in the old one's place, when it holds the verses there are now. */
function swapIn(verses: string): boolean {
  if (versesNow() !== verses) return false
  const db = getRawDatabase()
  db.run(`DROP TABLE IF EXISTS ${VERSES_FTS_TABLE}`)
  db.run(`ALTER TABLE ${NEXT_TABLE} RENAME TO ${VERSES_FTS_TABLE}`)
  return true
}

/**
 * Writes the Bibles' search index again next to the one in use, some verses
 * at a time, and puts it in its place once it is whole.
 */
export async function reindexVerses(work: HeavyWork): Promise<void> {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const step = `all-verses-${attempt}`
    const verses = await work.once(`${step}-begin`, makeNextTable)
    await indexVersesInPieces({ table: NEXT_TABLE, step }, work)
    if (await work.once(`${step}-swap`, () => swapIn(verses))) return
  }
  throw new Error('The Bibles kept changing while they were indexed')
}
