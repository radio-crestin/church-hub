import { indexVersesInPieces } from './indexVersesInPieces'
import { VERSES_FTS_TABLE } from './verseSearchState'
import type { HeavyWork } from '../../heavy-work/types'

/** Adds a new translation's verses to the search index, some at a time. */
export const indexTranslation = (translationId: number, work: HeavyWork) =>
  indexVersesInPieces(
    { table: VERSES_FTS_TABLE, step: 'verses', translationId },
    work,
  )
