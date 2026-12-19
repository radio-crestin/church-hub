import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { gunzipSync } from 'node:zlib'
import {
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from '@church-hub/permissions'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * A church updating from v0.1.110–v0.1.113, which merged Mixing's view and
 * control into `mixing.use` and had run upgrade_permissions_v1 already:
 * upgrade_permissions_v2 gives each `mixing.use` back as `mixing.view` and
 * `mixing.control`, and changes nothing else. A role or account edited since
 * the pages got their own permissions keeps what the church left it (no page
 * comes back), none is dated anew or queued for the library sync (each device
 * upgrades its own copy; a newer edit pulled from the church still wins), and
 * a later start changes nothing at all.
 */

const RELEASED_DB = new URL(
  './fixtures/released-v0.1.105.db.gz',
  import.meta.url,
)

/** 2026-12-15 00:00 UTC, when the pages got their permissions. */
const PAGES_SINCE = 1797292800
const DAY = 86400
/** v0.1.110 came out on 2026-12-18: an edit on it is dated after the pages. */
const EDITED_ON_V0_1_110 = PAGES_SINCE + 3 * DAY

const PAGES = ['music.use', 'livestream.use', 'live_translation.use']

interface Owner {
  permissions: string[]
  updatedAt: number
}

/** Roles a church made on v0.1.110–v0.1.113, as they were stored there. */
const ROLES: Record<string, Owner> = {
  'E2E v113 mixing only': {
    permissions: ['mixing.use'],
    updatedAt: EDITED_ON_V0_1_110,
  },
  // No livestream.use or live_translation.use: the admin left them out.
  'E2E v113 sound and songs': {
    permissions: ['mixing.use', 'songs.view', 'settings.view', 'music.use'],
    updatedAt: EDITED_ON_V0_1_110,
  },
  // The admin took Music away after v1 gave it.
  'E2E v113 no music': {
    permissions: [
      'songs.view',
      'settings.view',
      'livestream.use',
      'live_translation.use',
    ],
    updatedAt: EDITED_ON_V0_1_110,
  },
  // Untouched since before the pages: v1 gave it all three already.
  'E2E v113 old settings reader': {
    permissions: ['settings.view', 'mixing.use', ...PAGES],
    updatedAt: PAGES_SINCE - DAY,
  },
}

const DIRECT_USER = {
  uuid: 'e2e0113000000000000000000000d1ec',
  name: 'E2E v113 direct mixer',
  permissions: ['mixing.use', 'songs.view', 'settings.view', 'chat.use'],
  updatedAt: EDITED_ON_V0_1_110,
}

const MIXING_SPLIT: Record<string, string[]> = {
  'mixing.use': ['mixing.view', 'mixing.control'],
}

/** What v2 makes of a v0.1.113 permission list: the split, nothing else. */
const split = (permissions: string[]) =>
  permissions.flatMap((p) => MIXING_SPLIT[p] ?? p).sort()

test.describe.configure({ mode: 'serial', timeout: 300_000 })

let server: ExtraServer

function openDb(): DatabaseSync {
  return new DatabaseSync(server.databasePath)
}

/** Every role and user: when it was last edited, and what it holds. */
function owners(db: DatabaseSync): Record<string, Owner> {
  const read = (sql: string) =>
    db.prepare(sql).all() as {
      owner: string
      updated_at: number
      permissions: string | null
    }[]
  const rows = [
    ...read(`SELECT 'role:' || r.name AS owner, r.updated_at,
               (SELECT group_concat(permission, ',') FROM
                  (SELECT permission FROM role_permissions
                    WHERE role_id = r.id ORDER BY permission)) AS permissions
               FROM roles r`),
    ...read(`SELECT 'user:' || u.uuid AS owner, u.updated_at,
               (SELECT group_concat(permission, ',') FROM
                  (SELECT permission FROM user_permissions
                    WHERE user_id = u.id ORDER BY permission)) AS permissions
               FROM users u`),
  ]
  return Object.fromEntries(
    rows.map((row) => [
      row.owner,
      {
        updatedAt: row.updated_at,
        permissions: row.permissions ? row.permissions.split(',').sort() : [],
      },
    ]),
  )
}

/** The rows themselves, ids and dates included, to compare two starts. */
function rawRows(db: DatabaseSync) {
  const all = (sql: string) => db.prepare(sql).all()
  return {
    roles: all('SELECT id, uuid, name, updated_at FROM roles ORDER BY id'),
    users: all('SELECT id, uuid, name, updated_at FROM users ORDER BY id'),
    rolePermissions: all('SELECT * FROM role_permissions ORDER BY id'),
    userPermissions: all('SELECT * FROM user_permissions ORDER BY id'),
    upgrades: all(
      `SELECT * FROM app_settings WHERE key LIKE 'upgrade_permissions_%'
        ORDER BY key`,
    ),
  }
}

/** Library-sync changes queued for these roles' and users' uuids. */
function queued(db: DatabaseSync, uuids: string[]): unknown[] {
  return db
    .prepare(
      `SELECT entity_type, entity_uuid FROM sync_pending
        WHERE entity_uuid IN (${uuids.map(() => '?').join(',')})`,
    )
    .all(...uuids)
}

/**
 * Turns the database the current app made into what v0.1.113 left: v1 done
 * and v2 not, `mixing.use` where Mixing's permissions are, the church's own
 * roles and a user. Written as a pull applies the church's rows (the
 * change-tracking triggers off), so they keep their dates and queue nothing.
 */
function shapeAsV0_1_113(db: DatabaseSync): void {
  const run = (sql: string, ...params: (string | number)[]) =>
    db.prepare(sql).run(...params)
  db.exec('BEGIN')
  run('UPDATE sync_state SET applying = 1 WHERE id = 1')
  run("DELETE FROM app_settings WHERE key = 'upgrade_permissions_v2'")

  // Both worship team accounts held `mixing.use` on v0.1.113, and the grant
  // that gave Worship team its pages recorded mixing.use as given.
  for (const { uuid } of [WORSHIP_TEAM_ACCOUNT, WORSHIP_TEAM_LEAD_ACCOUNT]) {
    run(
      `DELETE FROM user_permissions
        WHERE permission IN ('mixing.view', 'mixing.control')
          AND user_id = (SELECT id FROM users WHERE uuid = ?)`,
      uuid,
    )
    run(
      `INSERT INTO user_permissions (user_id, permission)
       SELECT id, 'mixing.use' FROM users WHERE uuid = ?`,
      uuid,
    )
  }
  // Seeded on a syncing install, they went to the church long ago.
  run(
    "DELETE FROM sync_pending WHERE entity_type = 'user' AND entity_uuid IN (?, ?)",
    WORSHIP_TEAM_ACCOUNT.uuid,
    WORSHIP_TEAM_LEAD_ACCOUNT.uuid,
  )
  run(
    `DELETE FROM seeded_defaults WHERE item IN
       ('user_permission:worship_team:mixing.view',
        'user_permission:worship_team:mixing.control')`,
  )
  run(
    "INSERT INTO seeded_defaults (item) VALUES ('user_permission:worship_team:mixing.use')",
  )
  // The church took Livestream from Worship team on v0.1.110.
  run(
    `DELETE FROM user_permissions WHERE permission = 'livestream.use'
        AND user_id = (SELECT id FROM users WHERE uuid = ?)`,
    WORSHIP_TEAM_ACCOUNT.uuid,
  )
  run(
    'UPDATE users SET updated_at = ? WHERE uuid = ?',
    EDITED_ON_V0_1_110,
    WORSHIP_TEAM_ACCOUNT.uuid,
  )

  for (const [name, { permissions, updatedAt }] of Object.entries(ROLES)) {
    const { id } = db
      .prepare(
        `INSERT INTO roles (uuid, name, is_system, created_at, updated_at)
         VALUES (lower(hex(randomblob(16))), ?, 0, ?, ?) RETURNING id`,
      )
      .get(name, updatedAt, updatedAt) as { id: number }
    for (const permission of permissions) {
      run(
        'INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)',
        id,
        permission,
      )
    }
  }
  const { id: userId } = db
    .prepare(
      `INSERT INTO users (uuid, name, token, token_hash, is_active,
         is_super_admin, created_at, updated_at)
       VALUES (?, ?, 'e2e-v113-token', 'e2e-v113-token-hash', 1, 0, ?, ?)
       RETURNING id`,
    )
    .get(
      DIRECT_USER.uuid,
      DIRECT_USER.name,
      DIRECT_USER.updatedAt,
      DIRECT_USER.updatedAt,
    ) as { id: number }
  for (const permission of DIRECT_USER.permissions) {
    run(
      'INSERT INTO user_permissions (user_id, permission) VALUES (?, ?)',
      userId,
      permission,
    )
  }
  run('UPDATE sync_state SET applying = 0 WHERE id = 1')
  db.exec('COMMIT')
}

let v113: Record<string, Owner>
let upgraded: ReturnType<typeof rawRows>
let watched: string[]

test.beforeAll(async () => {
  server = new ExtraServer()
  writeFileSync(server.databasePath, gunzipSync(readFileSync(RELEASED_DB)))
  // The released database brought up to this app's tables, then put back
  // to how v0.1.113 stored permissions.
  await server.start()
  await server.stop()
  const db = openDb()
  try {
    shapeAsV0_1_113(db)
    v113 = owners(db)
    watched = (
      db
        .prepare(
          `SELECT uuid FROM roles WHERE name LIKE 'E2E v113 %'
           UNION ALL SELECT uuid FROM users WHERE uuid IN (?, ?, ?)`,
        )
        .all(
          DIRECT_USER.uuid,
          WORSHIP_TEAM_ACCOUNT.uuid,
          WORSHIP_TEAM_LEAD_ACCOUNT.uuid,
        ) as { uuid: string }[]
    ).map((row) => row.uuid)
  } finally {
    db.close()
  }
})

test.afterAll(async () => {
  await server?.dispose()
})

test('a v0.1.113 database: each mixing.use becomes mixing.view and mixing.control, and nothing else changes', async () => {
  // The shape is v0.1.113's: v1 done, v2 not, mixing.use where it was.
  expect(v113['role:E2E v113 mixing only']?.permissions).toEqual(['mixing.use'])
  expect(v113[`user:${WORSHIP_TEAM_ACCOUNT.uuid}`]?.permissions).toContain(
    'mixing.use',
  )
  expect(watched).toHaveLength(Object.keys(ROLES).length + 3)
  const before = openDb()
  try {
    expect(queued(before, watched)).toEqual([])
  } finally {
    before.close()
  }

  await server.start()
  await server.stop()

  const db = openDb()
  try {
    const now = owners(db)
    // Every role and user: the split and nothing else, dated as it was.
    expect(Object.keys(now).sort()).toEqual(Object.keys(v113).sort())
    for (const [owner, { permissions, updatedAt }] of Object.entries(v113)) {
      expect(now[owner], owner).toEqual({
        permissions: split(permissions),
        updatedAt,
      })
    }

    // Spelled out for the church's own roles, user and accounts.
    const role = (name: string) => now[`role:${name}`]?.permissions
    expect(role('E2E v113 mixing only')).toEqual([
      'mixing.control',
      'mixing.view',
    ])
    expect(role('E2E v113 sound and songs')).toEqual([
      'mixing.control',
      'mixing.view',
      'music.use',
      'settings.view',
      'songs.view',
    ])
    expect(role('E2E v113 no music')).toEqual([
      'live_translation.use',
      'livestream.use',
      'settings.view',
      'songs.view',
    ])
    expect(role('E2E v113 old settings reader')).toEqual(
      ['mixing.control', 'mixing.view', 'settings.view', ...PAGES].sort(),
    )
    expect(now[`user:${DIRECT_USER.uuid}`]).toEqual({
      permissions: [
        'chat.use',
        'mixing.control',
        'mixing.view',
        'settings.view',
        'songs.view',
      ],
      updatedAt: DIRECT_USER.updatedAt,
    })
    const worshipTeam = now[`user:${WORSHIP_TEAM_ACCOUNT.uuid}`]
    expect(worshipTeam).toEqual({
      permissions: WORSHIP_TEAM_ACCOUNT.permissions
        .filter((p) => p !== 'livestream.use')
        .sort(),
      updatedAt: EDITED_ON_V0_1_110,
    })
    expect(now[`user:${WORSHIP_TEAM_LEAD_ACCOUNT.uuid}`]?.permissions).toEqual(
      [...WORSHIP_TEAM_LEAD_ACCOUNT.permissions].sort(),
    )

    // No mixing.use is left anywhere.
    expect(
      db
        .prepare(
          `SELECT permission FROM role_permissions WHERE permission = 'mixing.use'
           UNION ALL
           SELECT permission FROM user_permissions WHERE permission = 'mixing.use'`,
        )
        .all(),
    ).toEqual([])
    // Nothing went to the library sync: each device upgrades its own copy.
    expect(queued(db, watched)).toEqual([])

    upgraded = rawRows(db)
    expect(
      (upgraded.upgrades as { key: string }[]).map((row) => row.key),
    ).toEqual(['upgrade_permissions_v1', 'upgrade_permissions_v2'])
  } finally {
    db.close()
  }
})

test('started again, the database stays exactly as v2 left it', async () => {
  expect(upgraded, 'the upgrade ran first').toBeTruthy()
  await server.start()
  await server.stop()

  const db = openDb()
  try {
    // Same rows, ids and dates: v2 (and v1) recorded once, never run again.
    expect(rawRows(db)).toEqual(upgraded)
    expect(queued(db, watched)).toEqual([])
  } finally {
    db.close()
  }
})
