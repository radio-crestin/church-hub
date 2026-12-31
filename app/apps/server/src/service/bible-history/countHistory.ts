import { count } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { bibleHistory } from '../../db/schema'

/** How many verses the Bible history has. */
export function countHistory(): number {
  return (
    getDatabase().select({ total: count() }).from(bibleHistory).get()?.total ??
    0
  )
}
