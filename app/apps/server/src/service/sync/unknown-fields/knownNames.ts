import { partsOf, SHAPES, type Shape } from './shapes'
import { getRawDatabase } from '../../../db'
import type { SyncEntityType } from '../../../db/schema/sync'
import type { SyncTransport } from '../syncConfigStore'
import { SYNCED_SETTING_KEYS, SYNCED_TABLES } from '../syncedTables'

/** Every field of a shape by its path (`schedule.items.itemConfig`). */
function* fieldNames(
  path: string,
  shape: Shape,
): Generator<{ name: string; isLater: boolean }> {
  for (const [field, known] of Object.entries(shape)) {
    const name = `${path}.${field}`
    const parts = partsOf(known)
    yield { name, isLater: parts ? parts.isLater === true : known === 'later' }
    if (parts) yield* fieldNames(name, parts.parts)
  }
}

/** The fields of the rows this version reads and writes. */
export const KNOWN_FIELDS = Object.entries(SHAPES).flatMap(([type, shape]) => [
  ...fieldNames(type, shape),
])

/** All this version reads of a church's data: its rows' fields, its settings. */
const KNOWN_NAMES = [
  ...KNOWN_FIELDS.map(({ name }) => name),
  ...SYNCED_SETTING_KEYS.map((key) => `setting:${key}`),
]

/**
 * What this version knows and the one that last read the church's data
 * didn't: it left that out, and only reading the whole church again brings
 * it. Empty when nothing is new, or nothing was ever read here.
 */
export function unreadNames(transport: SyncTransport): Set<string> {
  const row = getRawDatabase()
    .query<{ names: string }, [string]>(
      'SELECT names FROM sync_known_names WHERE transport = ?',
    )
    .get(transport)
  if (!row) return new Set()
  const read = new Set(JSON.parse(row.names) as string[])
  return new Set(KNOWN_NAMES.filter((name) => !read.has(name)))
}

/** Accounts and what they may do: taking a right away never waits. */
const NEVER_WAIT: ReadonlySet<string> = new Set(['user', 'role'])

/**
 * The kinds of rows the version before this one skipped something of: one
 * edited here before the church is read again may lack it, so it waits.
 */
export function typesNotReadYet(transport: SyncTransport): SyncEntityType[] {
  const types = new Set(
    [...unreadNames(transport)].map((name) => name.split(/[.:]/)[0]),
  )
  return SYNCED_TABLES.map(({ entityType }) => entityType).filter(
    (type) => types.has(type) && !NEVER_WAIT.has(type),
  )
}

/** This version read the whole church, in the transaction that wrote it. */
export function rememberKnownNames(transport: SyncTransport): void {
  getRawDatabase()
    .query(
      `INSERT INTO sync_known_names (transport, names) VALUES (?, ?)
       ON CONFLICT (transport) DO UPDATE SET names = excluded.names`,
    )
    .run(transport, JSON.stringify(KNOWN_NAMES))
}
