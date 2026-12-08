import { getRawDatabase } from '../../../../../server/src/db'
import { SYNCED_TABLES } from '../../../../../server/src/service/sync/syncedTables'
import { withTriggersSuppressed } from '../../../../../server/src/service/sync/syncStateStore'

/** What a church's database held before its start's seeds ran. */
export interface SyncedRowsMark {
  /** Each synced table's last row, and the roles' permissions' last. */
  lastRowids: Map<string, number>
  /** The deletions queued, as `type:uuid`. */
  tombstones: Set<string>
  /** The last change queued (a page's edit). */
  pendingSeq: number
}

/** A role's permissions: the seeds add the templates' to existing roles. */
const ROLE_PERMISSIONS = { table: 'role_permissions', filter: '1' }

/** The synced tables, and the rows of each that sync. */
const markedTables = () => [
  ...SYNCED_TABLES.map((synced) => ({
    table: synced.table,
    filter: (synced.rowFilter ?? '1').replaceAll('R.', ''),
  })),
  ROLE_PERMISSIONS,
]

const tableExists = (table: string) =>
  getRawDatabase()
    .query<{ n: number }, [string]>(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?",
    )
    .get(table)?.n === 1

/**
 * What a church's database holds before its start's seeds run. The seeds
 * are a new PC's library (the default roles and their permissions,
 * categories, settings, a first admin), each seeded once per database
 * (seedOnce): a start seeds only what this one never had, a default new in
 * an update or a first start reopened before the church was read. In a
 * browser that mirrors a church they would add to the church's rows and
 * send them up; the church's PC brings what an update adds. Null for a
 * database that isn't a church's yet.
 */
export function markChurchRows(): SyncedRowsMark | null {
  if (!tableExists('cloud_sync') || !tableExists('sync_pending')) return null
  const db = getRawDatabase()
  const lastRowids = new Map<string, number>()
  for (const { table } of markedTables()) {
    if (!tableExists(table)) continue
    const last = db
      .query<{ id: number }, []>(
        `SELECT COALESCE(MAX(rowid), 0) AS id FROM ${table}`,
      )
      .get()
    lastRowids.set(table, last?.id ?? 0)
  }
  const tombstones = db
    .query<{ key: string }, []>(
      "SELECT entity_type || ':' || entity_uuid AS key FROM sync_tombstones",
    )
    .all()
  const pending = db
    .query<{ seq: number }, []>(
      'SELECT COALESCE(MAX(seq), 0) AS seq FROM sync_pending',
    )
    .get()
  return {
    lastRowids,
    tombstones: new Set(tombstones.map(({ key }) => key)),
    pendingSeq: pending?.seq ?? 0,
  }
}

/**
 * Undoes what a start's seeds did to a church's database: the synced rows
 * they added go (rows only ever get a rowid past the last one), and so do
 * the changes and deletions they queued, unsent. What was there before (the
 * church's rows, the device's user, a page's edits) stays, with its queued
 * changes; the device's own settings the seeds added stay too.
 */
export function dropReseededRows(mark: SyncedRowsMark): void {
  const db = getRawDatabase()
  withTriggersSuppressed(() => {
    // References last: users before their roles, songs before categories.
    for (const { table, filter } of markedTables().reverse()) {
      if (!tableExists(table)) continue
      db.query(`DELETE FROM ${table} WHERE rowid > ? AND ${filter}`).run(
        mark.lastRowids.get(table) ?? 0,
      )
    }
  })
  db.query('DELETE FROM sync_pending WHERE seq > ?').run(mark.pendingSeq)
  const dropTombstone = db.query(
    'DELETE FROM sync_tombstones WHERE entity_type = ? AND entity_uuid = ?',
  )
  for (const { type, uuid } of db
    .query<{ type: string; uuid: string }, []>(
      'SELECT entity_type AS type, entity_uuid AS uuid FROM sync_tombstones',
    )
    .all()) {
    if (!mark.tombstones.has(`${type}:${uuid}`)) dropTombstone.run(type, uuid)
  }
}
