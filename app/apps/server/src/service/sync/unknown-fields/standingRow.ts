import { fillIn } from './fillIn'
import { type Fields, SHAPES } from './shapes'
import { withoutUnknown } from './withoutUnknown'
import { withoutUnread } from './withoutUnread'
import type { SyncEntityType } from '../../../db/schema/sync'
import type { LibraryAggregate } from '../types'

const asFields = (row: LibraryAggregate) => row as unknown as Fields
const asRow = (fields: Fields) => fields as unknown as LibraryAggregate

/** The row with only what this version knows: what two devices' edits join. */
export const knownPart = (
  type: SyncEntityType,
  row: LibraryAggregate,
): LibraryAggregate => asRow(withoutUnknown(SHAPES[type], asFields(row)))

/** The row without the empty fields its writer didn't know (withoutUnread). */
export const writtenPart = (
  type: SyncEntityType,
  row: LibraryAggregate,
  unread: ReadonlySet<string>,
): LibraryAggregate =>
  asRow(withoutUnread(type, SHAPES[type], asFields(row), unread))

/** The row with what `from`, another copy of it, has and it leaves out. */
export const filledFrom = (
  type: SyncEntityType,
  row: LibraryAggregate,
  from: Fields,
): LibraryAggregate => asRow(fillIn(SHAPES[type], asFields(row), from))

/**
 * The church's row, taken here: what its writer left out (an older version)
 * stays as it is in `local`, this device's.
 */
export const churchRowStands = (
  type: SyncEntityType,
  remote: LibraryAggregate,
  local: LibraryAggregate,
): LibraryAggregate => filledFrom(type, remote, asFields(local))

/**
 * This device's row stands (`row`, or the edits of both in it). What this
 * version doesn't know nobody edits here, so that is the church's, as
 * `remote` has it; what `remote` leaves out stays as in `local`. `local`
 * itself when that changes nothing.
 */
export function rowHereStands(
  type: SyncEntityType,
  row: LibraryAggregate,
  remote: LibraryAggregate,
  local: LibraryAggregate,
): LibraryAggregate {
  const shape = SHAPES[type]
  const [known, theirs] = [knownPart(type, row), knownPart(type, remote)]
  if (row === local && known === row && theirs === remote) return local
  return asRow(
    fillIn(
      shape,
      fillIn(shape, asFields(known), asFields(remote)),
      asFields(local),
    ),
  )
}
