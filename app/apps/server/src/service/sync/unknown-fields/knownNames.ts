import { partsOf, SHAPES, type Shape } from './shapes'
import { getRawDatabase } from '../../../db'
import type { SyncTransport } from '../syncConfigStore'
import { SYNCED_SETTING_KEYS } from '../syncedTables'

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

/** All this version reads of a church's data: its rows' fields, its settings. */
const KNOWN = [
  ...Object.entries(SHAPES).flatMap(([type, shape]) => [
    ...fieldNames(type, shape),
  ]),
  ...SYNCED_SETTING_KEYS.map((key) => ({
    name: `setting:${key}`,
    isLater: true,
  })),
]

/**
 * What this version knows and the one that last read the church's data
 * didn't: it left that out, and only reading the whole church again brings
 * it. A version before v0.1.128 kept no list: all that was ever added.
 * Empty when nothing is new.
 */
export function unreadNames(transport: SyncTransport): Set<string> {
  const row = getRawDatabase()
    .query<{ names: string }, [string]>(
      'SELECT names FROM sync_known_names WHERE transport = ?',
    )
    .get(transport)
  if (!row) return neverRead()
  const read = new Set(JSON.parse(row.names) as string[])
  return new Set(
    KNOWN.map(({ name }) => name).filter((name) => !read.has(name)),
  )
}

/** All that was added since the first version that syncs. */
export const neverRead = (): Set<string> =>
  new Set(KNOWN.filter(({ isLater }) => isLater).map(({ name }) => name))

/** This version read the whole church, in the transaction that wrote it. */
export function rememberKnownNames(transport: SyncTransport): void {
  getRawDatabase()
    .query(
      `INSERT INTO sync_known_names (transport, names) VALUES (?, ?)
       ON CONFLICT (transport) DO UPDATE SET names = excluded.names`,
    )
    .run(transport, JSON.stringify(KNOWN.map(({ name }) => name)))
}
