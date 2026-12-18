import { ROLE_TEMPLATES, SYSTEM_ROLES } from '@church-hub/permissions'

import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed:${level}] ${message}`)
}

const roleItem = (role: string) => `role:${role}`
const permissionItem = (role: string, permission: string) =>
  `role_permission:${role}:${permission}`

/**
 * Seeds the system roles and their template permissions, each once per
 * database (seedOnce): a permission the church took from a role, or a role
 * it removed, stays removed; one new in an update reaches the role once.
 * @throws Error if seeding fails
 */
export function seedSystemRoles(db: Database): void {
  log('debug', 'Seeding system roles and permissions...')

  try {
    // One transaction: every boot runs it, and each write on its own is a
    // commit (milliseconds each on a browser's OPFS database).
    db.transaction(seedRoleTemplates)(db)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error during seeding'
    throw new Error(
      `[seed] Failed to seed system roles: ${message}. Ensure the 'roles', 'role_permissions' and 'seeded_defaults' tables exist and have the correct schema.`,
    )
  }
}

function seedRoleTemplates(db: Database): void {
  const findRole = db.query<{ id: number }, [string]>(
    'SELECT id FROM roles WHERE name = ?',
  )
  for (const roleName of SYSTEM_ROLES) {
    const permissions = ROLE_TEMPLATES[roleName]
    seedOnce(db, roleItem(roleName), () =>
      db.run('INSERT OR IGNORE INTO roles (name, is_system) VALUES (?, 1)', [
        roleName,
      ]),
    )
    // Gone: the church removed it, and its permissions with it.
    const role = findRole.get(roleName)
    for (const permission of permissions) {
      seedOnce(db, permissionItem(roleName, permission), () => {
        if (!role) return
        db.run(
          'INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)',
          [role.id, permission],
        )
      })
    }
    log('debug', `Seeded role: ${roleName}`)
  }

  log('debug', 'System roles seeding complete')
}
