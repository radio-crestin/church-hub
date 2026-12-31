import { SHAPES } from './shapes'
import { isEmpty } from './withoutUnread'
import type { SyncEntityType } from '../../../db/schema/sync'
import { JOINABLE_ROWS } from '../join-edits/joinableRows'
import type { LibraryAggregate } from '../types'

/**
 * The row without those later fields it has nothing in that `isUnsaid`
 * names, which the church's row leaves out: an older version edited it. "Empty"
 * would clear them on a device that holds something in them, which sends it
 * back (holdsMore). Of songs and programs, what people write together.
 */
export function withoutUnsaid(
  type: SyncEntityType,
  row: LibraryAggregate,
  isUnsaid: (name: string) => boolean,
): LibraryAggregate {
  if (!JOINABLE_ROWS[type]) return row
  const unsaid = Object.entries(row).filter(
    ([name, value]) =>
      SHAPES[type][name] === 'later' && isEmpty(value) && isUnsaid(name),
  )
  if (unsaid.length === 0) return row
  const said = { ...row } as Record<string, unknown>
  for (const [name] of unsaid) delete said[name]
  return said as unknown as LibraryAggregate
}
