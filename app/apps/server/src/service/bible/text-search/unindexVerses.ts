import { VERSES_FTS_TABLE } from './verseSearchState'
import { getRawDatabase } from '../../../db'

/**
 * Takes verses (`ids`: a SELECT of their ids) out of the search index before
 * they are deleted. Only those it holds: a Bible stopped before it was
 * indexed isn't in it, and taking out what it never held breaks it for good.
 */
export function unindexVerses(ids: string, params: number[]): void {
  getRawDatabase().run(
    `DELETE FROM ${VERSES_FTS_TABLE} WHERE rowid IN (
       SELECT id FROM ${VERSES_FTS_TABLE}_docsize WHERE id IN (${ids}))`,
    params,
  )
}
