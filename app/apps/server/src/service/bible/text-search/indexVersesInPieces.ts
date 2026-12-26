import { getRawDatabase } from '../../../db'
import type { HeavyWork } from '../../heavy-work/types'

/** Verses indexed in one write: about 50 ms. */
const VERSES_PER_WRITE = 2000

interface Verses {
  /** The search index they go into. */
  table: string
  /** Names the job's steps: a job started again goes on after the last one. */
  step: string
  /** Only this translation's; every verse without it. */
  translationId?: number
}

/** Adds verses that are not in a search index yet, some at a time. */
export async function indexVersesInPieces(
  { table, step, translationId }: Verses,
  work: HeavyWork,
): Promise<void> {
  const db = getRawDatabase()
  const which = translationId === undefined ? '' : 'translation_id = ?3 AND'
  const only = translationId === undefined ? [] : [translationId]
  const indexAfter = (id: number): number | null => {
    const last = db
      .query<{ id: number | null }, number[]>(
        `SELECT MAX(id) AS id FROM (
           SELECT id FROM bible_verses WHERE ${which} id > ?1 ORDER BY id LIMIT ?2)`,
      )
      .get(id, VERSES_PER_WRITE, ...only)?.id
    if (last == null) return null
    db.query(
      `INSERT INTO ${table} (rowid, text)
       SELECT id, text FROM bible_verses WHERE ${which} id > ?1 AND id <= ?2
         AND id NOT IN (SELECT id FROM ${table}_docsize)`,
    ).run(id, last, ...only)
    return last
  }
  for (let last: number | null = 0; last !== null; ) {
    const after: number = last
    last = await work.once(`${step}-${after}`, () => indexAfter(after))
  }
}
