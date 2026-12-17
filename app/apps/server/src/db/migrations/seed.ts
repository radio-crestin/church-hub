import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed:${level}] ${message}`)
}

const ALL_PERMISSIONS = [
  'songs.view',
  'songs.create',
  'songs.edit',
  'songs.delete',
  'songs.add_to_queue',
  'songs.present_now',
  // Song versions — linked variants of the same hymn + auto-suggested
  // matches. Full view+CRUD set, each granted independently so admins
  // can dial in exactly which operators see / manage versions.
  'song_versions.view',
  'song_versions.create',
  'song_versions.edit',
  'song_versions.delete',
  'bible.view',
  'bible.import',
  'bible.delete',
  'bible.add_to_queue',
  'bible.present_now',
  'control_room.view',
  'control_room.control',
  'control_room.propose',
  'programs.view',
  'programs.create',
  'programs.edit',
  'programs.delete',
  'programs.import_to_queue',
  'programs.propose',
  'programs.approve',
  'queue.view',
  'queue.add',
  'queue.remove',
  'queue.reorder',
  'queue.clear',
  'settings.view',
  'settings.edit',
  'displays.view',
  'displays.create',
  'displays.edit',
  'displays.delete',
  'users.view',
  'users.create',
  'users.edit',
  'users.delete',
  // Application logs — view the local log files / clear them.
  'logs.view',
  'logs.clear',
  // Messages — the chat between the worship team and the control room.
  'chat.use',
  'chat.manage',
  // Mixing — open the sound console and change its sound; choose which one.
  'mixing.use',
  'mixing.setup',
  // Pages with one permission each: opening the page and using its controls.
  'music.use',
  'livestream.use',
  'live_translation.use',
]

const ROLE_TEMPLATES: Record<string, string[]> = {
  admin: ALL_PERMISSIONS,
  presenter: [
    'control_room.view',
    'control_room.control',
    'songs.view',
    'song_versions.view',
    'songs.add_to_queue',
    'songs.present_now',
    'bible.view',
    'bible.add_to_queue',
    'bible.present_now',
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'programs.view',
    'programs.import_to_queue',
    'displays.view',
    'chat.use',
    'music.use',
    'livestream.use',
  ],
  viewer: [
    'control_room.view',
    'songs.view',
    'song_versions.view',
    'bible.view',
    'programs.view',
    'queue.view',
    'displays.view',
  ],
  queue_manager: [
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'queue.clear',
    'songs.view',
    'song_versions.view',
    'songs.add_to_queue',
    'bible.view',
    'bible.add_to_queue',
    'programs.view',
    'programs.import_to_queue',
    'control_room.view',
  ],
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
  for (const [roleName, permissions] of Object.entries(ROLE_TEMPLATES)) {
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
