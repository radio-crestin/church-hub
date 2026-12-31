import { fillIn } from './fillIn'
import { KNOWN_FIELDS } from './knownNames'
import { leftOutNames } from './leftOutNames'
import { type Fields, SHAPES } from './shapes'
import { withoutUnknown } from './withoutUnknown'
import { isThereAt, withoutUnread } from './withoutUnread'
import type { SyncEntityType } from '../../../db/schema/sync'
import { sameValue } from '../join-edits/sameValue'
import type { LibraryAggregate } from '../types'

const asFields = (row: LibraryAggregate) => row as unknown as Fields
const asRow = (fields: Fields) => fields as unknown as LibraryAggregate

/** The row with only what this version knows: what two devices' edits join. */
export const knownPart = (
  type: SyncEntityType,
  row: LibraryAggregate,
): LibraryAggregate => asRow(withoutUnknown(SHAPES[type], asFields(row)))

/** What versions have added since the first that syncs. */
const LATER_FIELDS: ReadonlySet<string> = new Set(
  KNOWN_FIELDS.filter(({ isLater }) => isLater).map(({ name }) => name),
)

/** The row with only those later fields it has something in. */
const heldPart = (type: SyncEntityType, row: LibraryAggregate): Fields =>
  withoutUnread(type, SHAPES[type], asFields(row), LATER_FIELDS)

/**
 * The row without its empty fields named in `unread`, which its writer or
 * the church's row doesn't know: one that held something before the edit
 * (`base`) was emptied on purpose, and stays.
 */
export function writtenPart(
  type: SyncEntityType,
  row: LibraryAggregate,
  unread: ReadonlySet<string>,
  base?: LibraryAggregate,
): LibraryAggregate {
  const held = base && heldPart(type, base)
  const neverHeld = held
    ? new Set(
        [...unread].filter((name) => {
          const [kind, ...path] = name.split('.')
          return kind === type && !isThereAt(held, path)
        }),
      )
    : unread
  return asRow(withoutUnread(type, SHAPES[type], asFields(row), neverHeld))
}

/**
 * This device's row beside the church's same edit (every edit gets a later
 * time): what is empty only here, some version of the app skipped once. An
 * account's email is the church's, none too: v0.1.127 kept one that was
 * removed on another device, and it would let that person in again.
 */
export function sameEditPart(
  type: SyncEntityType,
  row: LibraryAggregate,
): LibraryAggregate {
  const held = heldPart(type, row)
  if (type !== 'user') return asRow(held)
  const { email: _, ...account } = held
  return asRow(account)
}

/** The row with what `from`, another copy of it, has and it leaves out. */
export const filledFrom = (
  type: SyncEntityType,
  row: LibraryAggregate,
  from: Fields,
): LibraryAggregate => asRow(fillIn(SHAPES[type], asFields(row), from))

/**
 * The church's row, taken here: what its writer left out (an older version)
 * and this device's (`local`) holds stays.
 */
export const churchRowStands = (
  type: SyncEntityType,
  remote: LibraryAggregate,
  local: LibraryAggregate,
): LibraryAggregate => filledFrom(type, remote, heldPart(type, local))

/**
 * Whether this device's row holds something the church's leaves out: an
 * older version edited it there without knowing that. It is sent back.
 */
export function holdsMore(
  type: SyncEntityType,
  local: LibraryAggregate,
  remote: LibraryAggregate,
): boolean {
  const filled = churchRowStands(type, remote, local)
  return filled !== remote && !sameValue(filled, remote)
}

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
  const [known, theirs] = [knownPart(type, row), knownPart(type, remote)]
  if (row === local && known === row && theirs === remote) return local
  return filledFrom(
    type,
    filledFrom(type, known, asFields(remote)),
    asFields(local),
  )
}

/**
 * The row as the shared file gets it. What neither side says stays unsaid:
 * what `remote` leaves out, and what was empty there while this device
 * hadn't read it (`unread`), as an earlier version here may have emptied it
 * in the file without knowing. A device that still holds it sends it back.
 */
export const asShared = (
  type: SyncEntityType,
  row: LibraryAggregate,
  remote: LibraryAggregate,
  unread: ReadonlySet<string>,
): LibraryAggregate =>
  writtenPart(type, row, new Set([...leftOutNames(type, remote), ...unread]))
