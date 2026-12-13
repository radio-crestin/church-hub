import { runOnce } from './runOnce'
import type { Database } from 'bun:sqlite'

const DONE_FLAG = 'comma_below_bible_letters_v1'

/** SQL for a column's text with ș ț in place of the cedilla ş ţ. */
const commaBelow = (column: string) =>
  `replace(replace(replace(replace(${column}, 'ş', 'ș'), 'ţ', 'ț'), 'Ş', 'Ș'), 'Ţ', 'Ț')`

/**
 * The Romanian Bibles: in Romanian, and written with ă (a Turkish Bible,
 * whose ş is right, can be in Romanian too: a file import says 'ro').
 */
const ROMANIAN_BIBLES = `SELECT t.id FROM bible_translations t
  WHERE t.language = 'ro' AND EXISTS (
    SELECT 1 FROM bible_verses v WHERE v.translation_id = t.id AND instr(v.text, 'ă') > 0
  )`

/** Rewrites a column of the Romanian Bibles' rows; returns how many changed. */
function commaBelowIn(db: Database, table: string, column: string): number {
  return db.run(
    `UPDATE ${table} SET ${column} = ${commaBelow(column)}
     WHERE translation_id IN (${ROMANIAN_BIBLES})
       AND ${column} <> ${commaBelow(column)}`,
  ).changes
}

/**
 * Gives the Romanian Bibles already installed the comma-below letters the
 * bundled one now has (ş → ș, ţ → ț), in their verses and book names. Bibles
 * are not synced, so this stays on the device. The verse search index is
 * rebuilt from the new text (~0.2 s for 62k verses on a PC), though its
 * tokenizer (unicode61 remove_diacritics 2) reads both forms alike.
 */
export function commaBelowBibleLetters(db: Database): void {
  runOnce(db, DONE_FLAG, () => {
    db.transaction(() => {
      commaBelowIn(db, 'bible_books', 'book_name')
      if (commaBelowIn(db, 'bible_verses', 'text') === 0) return
      db.run("INSERT INTO bible_verses_fts(bible_verses_fts) VALUES('rebuild')")
    })()
  })
}
