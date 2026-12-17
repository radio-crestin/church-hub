import type { Database } from 'bun:sqlite'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import { upgradePermissions } from '../../service/users/upgradePermissions'

const OWNERS = [
  { table: 'roles', grants: 'role_permissions', column: 'role_id' },
  { table: 'users', grants: 'user_permissions', column: 'user_id' },
] as const

type Owner = (typeof OWNERS)[number]

function upgradeOwners(db: Database, owner: Owner): void {
  const rows = db
    .query<{ id: number; updated_at: number }, []>(
      `SELECT id, updated_at FROM ${owner.table}`,
    )
    .all()
  const readGrants = db.query<{ permission: string }, [number]>(
    `SELECT permission FROM ${owner.grants} WHERE ${owner.column} = ?`,
  )
  const remove = db.query(
    `DELETE FROM ${owner.grants} WHERE ${owner.column} = ? AND permission = ?`,
  )
  const add = db.query(
    `INSERT OR IGNORE INTO ${owner.grants} (${owner.column}, permission) VALUES (?, ?)`,
  )
  for (const { id, updated_at } of rows) {
    const held = readGrants.all(id).map((row) => row.permission)
    const upgraded = upgradePermissions(held, updated_at)
    for (const permission of held) {
      if (!upgraded.includes(permission)) remove.run(id, permission)
    }
    for (const permission of upgraded) add.run(id, permission)
  }
}

/**
 * Renames and grants each role's and user's permissions as this version
 * names them (upgradePermissions), once per database. Only on this device,
 * like the other permission seeds: every device of a church upgrades its
 * own copy the same way, and pulls from the others go through the same rule.
 */
export function upgradeStoredPermissions(db: Database): void {
  db.transaction(() =>
    withTriggersSuppressed(() => {
      for (const owner of OWNERS) upgradeOwners(db, owner)
    }),
  )()
}
