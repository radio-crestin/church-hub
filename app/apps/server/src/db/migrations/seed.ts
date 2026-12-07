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
  'programs.view',
  'programs.create',
  'programs.edit',
  'programs.delete',
  'programs.import_to_queue',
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

/**
 * Seeds system roles and their permissions
 * Uses INSERT OR IGNORE to avoid duplicates on subsequent runs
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
      `[seed] Failed to seed system roles: ${message}. Ensure the 'roles' and 'role_permissions' tables exist and have the correct schema.`,
    )
  }
}

function seedRoleTemplates(db: Database): void {
  for (const [roleName, permissions] of Object.entries(ROLE_TEMPLATES)) {
    // Insert role if it doesn't exist
    db.run('INSERT OR IGNORE INTO roles (name, is_system) VALUES (?, 1)', [
      roleName,
    ])

    // Get the role ID
    const role = db
      .query('SELECT id FROM roles WHERE name = ?')
      .get(roleName) as { id: number } | null

    if (!role) {
      throw new Error(
        `[seed] Failed to insert or retrieve role '${roleName}'. The roles table may be missing or corrupted.`,
      )
    }

    // Insert permissions for this role
    for (const permission of permissions) {
      db.run(
        'INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)',
        [role.id, permission],
      )
    }
    log(
      'debug',
      `Seeded role: ${roleName} with ${permissions.length} permissions`,
    )
  }

  log('debug', 'System roles seeding complete')
}
