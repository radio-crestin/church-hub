import type { OtherVersion } from './otherVersion'
import { getRawDatabase } from '../../../db'
import type { SyncEntityType } from '../../../db/schema/sync'

/** The other versions kept with a row, the newest first. */
export function getOtherVersions(
  entityType: SyncEntityType,
  uuid: string,
): OtherVersion[] {
  const row = getRawDatabase()
    .query<{ versions: string }, [string, string]>(
      `SELECT versions FROM sync_other_versions
        WHERE entity_type = ? AND entity_uuid = ?`,
    )
    .get(entityType, uuid)
  return row ? (JSON.parse(row.versions) as OtherVersion[]) : []
}

/** Those of every row of a kind that has some, by the row's uuid. */
export function listOtherVersions(
  entityType: SyncEntityType,
): Map<string, OtherVersion[]> {
  return new Map(
    getRawDatabase()
      .query<{ entity_uuid: string; versions: string }, [string]>(
        `SELECT entity_uuid, versions FROM sync_other_versions
          WHERE entity_type = ?`,
      )
      .all(entityType)
      .map((row) => [row.entity_uuid, JSON.parse(row.versions)]),
  )
}

/** Keeps exactly `versions` with a row. */
export function setOtherVersions(
  entityType: SyncEntityType,
  uuid: string,
  versions: OtherVersion[],
): void {
  const db = getRawDatabase()
  if (versions.length === 0) {
    db.query(
      'DELETE FROM sync_other_versions WHERE entity_type = ? AND entity_uuid = ?',
    ).run(entityType, uuid)
    return
  }
  db.query(
    `INSERT INTO sync_other_versions (entity_type, entity_uuid, versions)
     VALUES (?, ?, ?)
     ON CONFLICT (entity_type, entity_uuid) DO UPDATE SET
       versions = excluded.versions`,
  ).run(entityType, uuid, JSON.stringify(versions))
}
