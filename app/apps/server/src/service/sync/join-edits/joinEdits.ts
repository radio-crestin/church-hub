import { randomUUID } from 'node:crypto'

import { JOINABLE_ROWS, type JoinableRow, writtenFields } from './joinableRows'
import { type Joined, joinFields } from './joinFields'
import { joinLists } from './joinLists'
import {
  MAX_OTHER_VERSIONS,
  type OtherVersion,
  type VersionOrigin,
} from './otherVersion'
import type { SyncEntityType } from '../../../db/schema/sync'
import type { LibraryAggregate } from '../types'

type Row = LibraryAggregate & Record<string, unknown>
type Part = { sortOrder?: number }

/** A list's parts without their place, which is their place in the list. */
const partsOf = (row: Row, list: string): object[] =>
  ((row[list] ?? []) as Part[]).map(({ sortOrder: _, ...part }) => part)

/** The names either side added, without those either took away. */
function joinSets(base: unknown, shown: unknown, other: unknown): unknown {
  if (!Array.isArray(shown) || !Array.isArray(other)) return shown ?? other
  const was = new Set((base as string[] | undefined) ?? [])
  return [...new Set([...shown, ...other])]
    .filter(
      (name) =>
        !was.has(name) || (shown.includes(name) && other.includes(name)),
    )
    .sort()
}

/** `shown` with what `other` changed since `base`; `shown` where they clash. */
function joinRows(
  { fields, sets, list, nameOf }: JoinableRow,
  base: Row,
  shown: Row,
  other: Row,
): Joined<Row> {
  const joined = joinFields(base, shown, other, fields)
  const parts = joinLists(
    partsOf(base, list),
    partsOf(shown, list),
    partsOf(other, list),
    nameOf,
  )
  const value = { ...joined.value } as Row
  for (const set of sets) {
    value[set] = joinSets(base[set], shown[set], other[set])
  }
  value[list] = parts.value.map((part, sortOrder) => ({ ...part, sortOrder }))
  return { value, conflict: joined.conflict || parts.conflict }
}

/** Every version either side keeps, without those one side is done with. */
function joinOtherVersions(base: Row, a: Row, b: Row): OtherVersion[] {
  const of = (row: Row) => (row.otherVersions ?? []) as OtherVersion[]
  const has = (row: Row, id: string) =>
    row.otherVersions === undefined || of(row).some((held) => held.id === id)
  const all = new Map([...of(a), ...of(b)].map((held) => [held.id, held]))
  return [...all.values()].filter(
    ({ id }) =>
      !of(base).some((held) => held.id === id) || (has(a, id) && has(b, id)),
  )
}

const originOf = (row: Row): VersionOrigin => ({
  device: row.modifiedByDevice ?? null,
  savedAt: row.updatedAt,
})

const newest = (a: unknown, b: unknown) =>
  a == null && b == null ? null : Math.max(Number(a ?? 0), Number(b ?? 0))

/**
 * One song or program edited on this device and on another since `base`,
 * the row both started from: the edits of both. Where both changed the same
 * part, the newest edit shows and the other version is kept with the row
 * (`otherVersions`), one tap away. Null for a kind of row that isn't
 * joined: there the newest wins (mergeLibraries).
 *
 * It is newer than either, so every device takes it.
 */
export function joinEdits(
  entityType: SyncEntityType,
  base: LibraryAggregate,
  local: LibraryAggregate,
  remote: LibraryAggregate,
): Joined<LibraryAggregate> | null {
  const kind = JOINABLE_ROWS[entityType]
  if (!kind) return null
  const was = base as Row
  const here = local as Row
  const there = remote as Row
  const isLocalNewer = here.updatedAt >= there.updatedAt
  const newer = isLocalNewer ? here : there
  const older = isLocalNewer ? there : here

  const { value, conflict } = joinRows(kind, was, newer, older)
  let otherVersions = joinOtherVersions(was, here, there)
  if (conflict) {
    const kept = joinRows(kind, was, older, newer).value
    otherVersions = [
      {
        id: randomUUID(),
        ...originOf(older),
        shown: originOf(newer),
        fields: writtenFields(kind, kept),
      },
      ...otherVersions,
    ].slice(0, MAX_OTHER_VERSIONS)
  }
  for (const field of kind.usage)
    value[field] = newest(here[field], there[field])
  return {
    value: {
      ...value,
      otherVersions,
      modifiedByDevice: here.modifiedByDevice ?? null,
      updatedAt: newer.updatedAt + 1,
    } as LibraryAggregate,
    conflict,
  }
}
