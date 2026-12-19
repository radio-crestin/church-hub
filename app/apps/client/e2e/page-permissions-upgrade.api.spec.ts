import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { gunzipSync } from 'node:zlib'
import { WORSHIP_TEAM_ACCOUNT } from '@church-hub/permissions'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * A church's roles on an older app keep the pages they had once Music,
 * Livestream and Live translation get permissions of their own: a role that
 * held settings.view gets the three page permissions (unless edited since
 * they came). Mixing's view and control stay apart, and a role that held
 * `mixing.use` (v0.1.110 to v0.1.113 merged them into it) gets both back.
 */

const RELEASED_DB = new URL(
  './fixtures/released-v0.1.105.db.gz',
  import.meta.url,
)

/** 2026-12-15 00:00 UTC, when the pages got their permissions. */
const PAGES_SINCE = 1797292800

const PAGES = ['music.use', 'livestream.use', 'live_translation.use']

const ROLES: Record<string, { permissions: string[]; updatedAt: number }> = {
  'E2E settings reader': {
    permissions: ['songs.view', 'settings.view'],
    updatedAt: PAGES_SINCE - 86400,
  },
  'E2E edited since': {
    permissions: ['songs.view', 'settings.view'],
    updatedAt: PAGES_SINCE + 86400,
  },
  'E2E mixing watcher': {
    permissions: ['mixing.view'],
    updatedAt: PAGES_SINCE - 86400,
  },
  'E2E mixing operator': {
    permissions: ['mixing.view', 'mixing.control', 'mixing.setup'],
    updatedAt: PAGES_SINCE - 86400,
  },
  'E2E merged mixing user': {
    permissions: ['mixing.use'],
    updatedAt: PAGES_SINCE + 86400,
  },
}

test.describe.configure({ mode: 'serial', timeout: 300_000 })

let server: ExtraServer

test.beforeAll(() => {
  server = new ExtraServer()
  writeFileSync(server.databasePath, gunzipSync(readFileSync(RELEASED_DB)))
  const db = new DatabaseSync(server.databasePath)
  try {
    for (const [name, { permissions, updatedAt }] of Object.entries(ROLES)) {
      const { id } = db
        .prepare(
          `INSERT INTO roles (name, is_system, created_at, updated_at)
           VALUES (?, 0, ?, ?) RETURNING id`,
        )
        .get(name, updatedAt, updatedAt) as { id: number }
      for (const permission of permissions) {
        db.prepare(
          'INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)',
        ).run(id, permission)
      }
    }
  } finally {
    db.close()
  }
})

test.afterAll(async () => {
  await server?.dispose()
})

function permissions(sql: string, owner: string): string[] {
  const db = new DatabaseSync(server.databasePath)
  try {
    return (db.prepare(sql).all(owner) as { permission: string }[]).map(
      (row) => row.permission,
    )
  } finally {
    db.close()
  }
}

const permissionsOf = (role: string) =>
  permissions(
    `SELECT permission FROM role_permissions
      WHERE role_id = (SELECT id FROM roles WHERE name = ?)
      ORDER BY permission`,
    role,
  )

const accountPermissions = (uuid: string) =>
  permissions(
    `SELECT permission FROM user_permissions
      WHERE user_id = (SELECT id FROM users WHERE uuid = ?)`,
    uuid,
  )

test('roles keep their pages under the new permissions', async () => {
  await server.start()
  await server.stop()

  expect(permissionsOf('E2E settings reader')).toEqual(
    expect.arrayContaining(['settings.view', ...PAGES]),
  )
  for (const page of PAGES) {
    expect(permissionsOf('E2E edited since')).not.toContain(page)
  }
  expect(permissionsOf('E2E mixing watcher')).toEqual(['mixing.view'])
  expect(permissionsOf('E2E mixing operator')).toEqual([
    'mixing.control',
    'mixing.setup',
    'mixing.view',
  ])
  expect(permissionsOf('E2E merged mixing user')).toEqual([
    'mixing.control',
    'mixing.view',
  ])
  // The admin role holds every permission, the new ones too.
  expect(permissionsOf('admin')).toEqual(
    expect.arrayContaining([
      ...PAGES,
      'mixing.view',
      'mixing.control',
      'mixing.setup',
    ]),
  )
  expect(permissionsOf('admin')).not.toContain('mixing.use')
  // Worship team, new to this install, comes with all it may do.
  expect(accountPermissions(WORSHIP_TEAM_ACCOUNT.uuid).sort()).toEqual(
    [...WORSHIP_TEAM_ACCOUNT.permissions].sort(),
  )
})
