import type { DatabaseSync } from 'node:sqlite'
import {
  DEFAULT_ACCOUNTS,
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
} from '@church-hub/permissions'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { asOlderVersion } from './helpers/as-older-version'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { withDatabase } from './helpers/plain-secrets'
import { type Change, published } from './helpers/published-changes'
import { SyncService } from './helpers/sync-service'

/**
 * A start seeds each default (a system role and its permissions, a song
 * category, a church setting, the first admin) once per database. What the
 * church removed afterwards stays removed when the PC restarts, on the PC
 * and in its church's bucket: the restart sends none of it back. A
 * permission new in an update still reaches its role, once, and Worship
 * team's new ones (the chat, proposals) reach it on this PC only.
 */

test.describe.configure({ mode: 'serial', timeout: 600_000 })

/** A permission the church takes from "presenter". */
const REMOVED_PERMISSION = 'songs.present_now'
/** A default category the church deletes (its 198 songs go with it). */
const REMOVED_CATEGORY = 'Laudele Domnului'
/** A default church setting the church deletes. */
const REMOVED_SETTING = 'search_synonyms'
/** One of "viewer"'s template permissions, as if an update added it. */
const NEW_PERMISSION = 'displays.view'
/** The rows a start's seeds write, none of them a restart's to send. */
const SEEDED_TYPES = ['role', 'user', 'song_category', 'setting']

const s3 = new FakeS3()
const service = new SyncService()
const pc = new ExtraServer()
let api: APIRequestContext
let churchId = ''
let readUrl = ''
let phoneToken = ''

const now = () => Math.floor(Date.now() / 1000)
const pcEnv = () => ({ CHURCH_HUB_SYNC_URL: service.url })
const sorted = (items: string[]) => [...items].sort()

/**
 * Syncs until the PC has nothing left to send and has read all the church
 * has (its read cursor at the bucket's head). Nothing pending is not enough:
 * while a cycle is under way (the one a start runs), /api/sync/now answers
 * at once, before that cycle's pull lands.
 */
async function syncUntilIdle() {
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        const { pendingCount, cloud } = (
          await (await api.get('/api/sync/status')).json()
        ).data
        const head = (await (await fetch(`${readUrl}/head.json`)).json()) as {
          seq: number
        }
        return pendingCount === 0 && cloud?.seq >= head.seq
      },
      {
        message: 'the PC sent all it has and read all the church has',
        timeout: 180_000,
        intervals: [500, 1000, 2000],
      },
    )
    .toBe(true)
}

async function rolePermissions(name: string): Promise<string[]> {
  const roles = (await (await api.get('/api/roles')).json()).data as {
    name: string
    permissions: string[]
  }[]
  return roles.find((role) => role.name === name)?.permissions ?? []
}

async function categoryNames(): Promise<string[]> {
  const categories = (await (await api.get('/api/categories')).json()).data as {
    name: string
  }[]
  return categories.map((category) => category.name)
}

async function setting(key: string): Promise<unknown> {
  return (await (await api.get(`/api/settings/app_settings/${key}`)).json())
    .data
}

/** The latest change of each row `matches` names, as the bucket holds them. */
async function latestOf(
  type: string,
  matches: (change: Change) => boolean,
): Promise<Change[]> {
  const changes = (await published(readUrl)).filter(
    (change) => change.type === type,
  )
  const uuids = new Set(changes.filter(matches).map((change) => change.uuid))
  return [...uuids].map(
    (uuid) => changes.filter((change) => change.uuid === uuid).at(-1) as Change,
  )
}

/** The role `name` as the church's bucket holds it last. */
async function publishedRole(name: string): Promise<Change> {
  const [role] = await latestOf('role', (change) => change.data?.name === name)
  expect(role, `role ${name} in the bucket`).toBeTruthy()
  return role
}

/** The user `uuid` as the church's bucket holds it last. */
async function publishedUser(uuid: string): Promise<Change> {
  const [user] = await latestOf('user', (change) => change.uuid === uuid)
  expect(user, `user ${uuid} in the bucket`).toBeTruthy()
  return user
}

/** The church's admin, on a phone, sets a role's permissions; the PC applies it. */
async function setRolePermissions(name: string, permissions: string[]) {
  const role = await publishedRole(name)
  const response = await fetch(
    `${service.url}/sync/churches/${churchId}/changes`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${phoneToken}`,
      },
      body: JSON.stringify({
        changes: [
          {
            type: 'role',
            uuid: role.uuid,
            op: 'upsert',
            baseVersion: role.version,
            data: { ...role.data, permissions, updatedAt: now() + 5 },
          },
        ],
      }),
    },
  )
  expect(response.status, JSON.stringify(await response.json())).toBe(200)
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        return sorted(await rolePermissions(name))
      },
      { timeout: 60_000, intervals: [500, 1000, 2000] },
    )
    .toEqual(sorted(permissions))
}

/**
 * Restarts the PC (`edit`: its database meanwhile) and syncs it. The
 * changes it published since, of the kinds its seeds write.
 */
async function restartPc(
  edit?: Parameters<typeof withDatabase>[1],
): Promise<Change[]> {
  await syncUntilIdle()
  const before = (await published(readUrl)).length
  await api.dispose()
  await pc.stop()
  if (edit) withDatabase(pc.databasePath, edit)
  await pc.start(pcEnv())
  api = await pc.adminRequest()
  await syncUntilIdle()
  return (await published(readUrl))
    .slice(before)
    .filter((change) => SEEDED_TYPES.includes(change.type))
}

test.beforeAll(async () => {
  await s3.start()
  await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
  await pc.start(pcEnv())
  api = await pc.adminRequest()
  const connected = await api.post('/api/sync/cloud', {
    data: { serviceUrl: service.url },
  })
  expect(connected.status()).toBe(200)
  ;({ churchId, readUrl } = (await connected.json()).data)
  await syncUntilIdle()

  const users = (await (await api.get('/api/auth/local-users')).json())
    .data as { id: number; isSuperAdmin: boolean }[]
  const minted = await api.post('/api/sync/cloud/devices', {
    data: {
      userId: users.find((user) => user.isSuperAdmin)?.id,
      name: 'E2E admin phone',
    },
  })
  expect(minted.status()).toBe(201)
  phoneToken = (await minted.json()).data.token
})

test.afterAll(async () => {
  await api?.dispose()
  await pc.dispose()
  await service.dispose()
  await s3.stop()
})

test('what the church removed stays removed through updates and restarts; a permission new in an update reaches its role once', async () => {
  const template = await rolePermissions('presenter')
  expect(template).toContain(REMOVED_PERMISSION)
  await setRolePermissions(
    'presenter',
    template.filter((permission) => permission !== REMOVED_PERMISSION),
  )
  const categories = (await (await api.get('/api/categories')).json()).data as {
    id: number
    name: string
  }[]
  const category = categories.find((item) => item.name === REMOVED_CATEGORY)
  expect(category, 'a default category').toBeTruthy()
  expect((await api.delete(`/api/categories/${category?.id}`)).ok()).toBe(true)
  expect(await setting(REMOVED_SETTING)).not.toBeNull()
  expect(
    (await api.delete(`/api/settings/app_settings/${REMOVED_SETTING}`)).ok(),
  ).toBe(true)

  // The restart updates from a version whose "viewer" template lacked the
  // permission: the role without it, and never offered it.
  const sent = await restartPc((db) =>
    asOlderVersion(db, () => {
      db.prepare(
        `DELETE FROM role_permissions WHERE permission = ?
           AND role_id = (SELECT id FROM roles WHERE name = 'viewer')`,
      ).run(NEW_PERMISSION)
      db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(
        `role_permission:viewer:${NEW_PERMISSION}`,
      )
    }),
  )

  // Only the new permission is sent: nothing the church removed comes back.
  expect(sent.map((change) => [change.type, change.data?.name])).toEqual([
    ['role', 'viewer'],
  ])
  expect(await rolePermissions('viewer')).toContain(NEW_PERMISSION)
  expect((await publishedRole('viewer')).data?.permissions).toContain(
    NEW_PERMISSION,
  )
  expect(await rolePermissions('presenter')).not.toContain(REMOVED_PERMISSION)
  expect(await categoryNames()).not.toContain(REMOVED_CATEGORY)
  expect(await setting(REMOVED_SETTING)).toBeNull()
  expect((await publishedRole('presenter')).data?.permissions).not.toContain(
    REMOVED_PERMISSION,
  )
  const removedCategory = await latestOf(
    'song_category',
    (change) => change.data?.name === REMOVED_CATEGORY,
  )
  expect(removedCategory.map((change) => change.op)).toEqual(['delete'])
  const [synonyms] = await latestOf(
    'setting',
    (change) => change.uuid === REMOVED_SETTING,
  )
  expect(synonyms.op).toBe('delete')

  // The church takes the new permission away again. The next start updates
  // from a version before seeded_defaults, which seeded every default on
  // every start: what is missing now, the church removed, so it stays out.
  await setRolePermissions(
    'viewer',
    (await rolePermissions('viewer')).filter(
      (permission) => permission !== NEW_PERMISSION,
    ),
  )
  expect(
    await restartPc((db) => db.exec('DROP TABLE seeded_defaults')),
  ).toEqual([])
  expect(await rolePermissions('presenter')).not.toContain(REMOVED_PERMISSION)
  expect(await rolePermissions('viewer')).not.toContain(NEW_PERMISSION)
  expect(await categoryNames()).not.toContain(REMOVED_CATEGORY)
  expect(await setting(REMOVED_SETTING)).toBeNull()
})

/** Permissions updates gave Worship team (grant-default-account-permissions). */
const CHAT = 'chat.use'
const PROPOSE = 'control_room.propose'

/** Worship team as this PC holds it: its permissions and its date. */
function worshipTeamHere(): { permissions: string[]; updatedAt: number } {
  return withDatabase(pc.databasePath, (db) => {
    const { id, updated_at } = db
      .prepare('SELECT id, updated_at FROM users WHERE uuid = ?')
      .get(WORSHIP_TEAM_ACCOUNT.uuid) as { id: number; updated_at: number }
    const permissions = (
      db
        .prepare('SELECT permission FROM user_permissions WHERE user_id = ?')
        .all(id) as { permission: string }[]
    ).map((row) => row.permission)
    return { permissions, updatedAt: updated_at }
  })
}

/**
 * The PC's database as a version before these permissions left it (no edit
 * of its own).
 */
function beforeGranting(db: DatabaseSync, permissions: string[]) {
  asOlderVersion(db, () => {
    for (const permission of permissions) {
      db.prepare(
        `DELETE FROM user_permissions WHERE permission = ?
           AND user_id = (SELECT id FROM users WHERE uuid = ?)`,
      ).run(permission, WORSHIP_TEAM_ACCOUNT.uuid)
      db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(
        `user_permission:${WORSHIP_TEAM_ACCOUNT.key}:${permission}`,
      )
    }
  })
}

const beforeTheChat = (db: DatabaseSync) => beforeGranting(db, [CHAT])

/** The church's admin, on a phone, takes the chat from Worship team. */
async function churchTakesTheChat() {
  const account = await publishedUser(WORSHIP_TEAM_ACCOUNT.uuid)
  const response = await fetch(
    `${service.url}/sync/churches/${churchId}/changes`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${phoneToken}`,
      },
      body: JSON.stringify({
        changes: [
          {
            type: 'user',
            uuid: account.uuid,
            op: 'upsert',
            baseVersion: account.version,
            data: {
              ...account.data,
              permissions: (account.data?.permissions as string[]).filter(
                (permission) => permission !== CHAT,
              ),
              updatedAt: now() + 5,
            },
          },
        ],
      }),
    },
  )
  expect(response.status, JSON.stringify(await response.json())).toBe(200)
}

test('the default accounts and a Worship team permission reach the church once; what the church took away stays away', async ({}) => {
  await test.step('the default accounts reach the church once and a deletion keeps one away; an update gives Worship team its new permissions on this PC only', async () => {
    for (const account of DEFAULT_ACCOUNTS) {
      const [inChurch] = await latestOf(
        'user',
        (change) => change.uuid === account.uuid,
      )
      expect(inChurch?.op, account.key).toBe('upsert')
    }
    const users = (await (await api.get('/api/users')).json()).data as {
      id: number
      name: string
    }[]
    const publicName = (await publishedUser(PUBLIC_ACCOUNT.uuid)).data?.name
    const user = users.find((entry) => entry.name === publicName)
    expect((await api.delete(`/api/users/${user?.id}`)).ok()).toBe(true)
    // A deletion is no pending change: wait for the church to have it.
    await expect
      .poll(
        async () => {
          await api.post('/api/sync/now')
          return (await publishedUser(PUBLIC_ACCOUNT.uuid)).op
        },
        { timeout: 60_000, intervals: [500, 1000, 2000] },
      )
      .toBe('delete')

    // A start that never seeded it (an older version's database, its local
    // deletion forgotten): the church deleted it, so it is not made again.
    // The same start updates from a version before the chat and proposals:
    // Worship team gets both on this PC only, its date unchanged, nothing
    // sent.
    const before = worshipTeamHere()
    const sent = await restartPc((db) => {
      db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(
        `user:${PUBLIC_ACCOUNT.key}`,
      )
      db.prepare('DELETE FROM sync_tombstones WHERE entity_uuid = ?').run(
        PUBLIC_ACCOUNT.uuid,
      )
      beforeGranting(db, [CHAT, PROPOSE])
    })

    expect(sent).toEqual([])
    const after = (await (await api.get('/api/users')).json()).data as {
      name: string
    }[]
    expect(after.map((entry) => entry.name)).not.toContain(publicName)
    const worshipTeam = worshipTeamHere()
    expect(worshipTeam.permissions).toEqual(
      expect.arrayContaining([CHAT, PROPOSE]),
    )
    expect(worshipTeam.updatedAt).toBe(before.updatedAt)
    const queued = withDatabase(pc.databasePath, (db) =>
      db
        .prepare(
          "SELECT entity_uuid FROM sync_pending WHERE entity_type = 'user'",
        )
        .all(),
    )
    expect(queued).toEqual([])
  })
  await test.step('a PC that updates after the church took the permission away elsewhere does not bring it back', async () => {
    // Taken away while this PC is off, then the PC starts updated: its own
    // grant is older than the church's edit, which wins on the pull.
    await syncUntilIdle()
    await api.dispose()
    await pc.stop()
    await churchTakesTheChat()
    withDatabase(pc.databasePath, beforeTheChat)
    await pc.start(pcEnv())
    api = await pc.adminRequest()
    await syncUntilIdle()
    expect(worshipTeamHere().permissions).not.toContain(CHAT)
    expect(
      (await publishedUser(WORSHIP_TEAM_ACCOUNT.uuid)).data?.permissions,
    ).not.toContain(CHAT)

    // The PC already had the church's edit when it updated: no grant at all.
    const sent = await restartPc(beforeTheChat)
    expect(worshipTeamHere().permissions).not.toContain(CHAT)
    expect(sent.filter((change) => change.type === 'user')).toEqual([])
    expect(
      (await publishedUser(WORSHIP_TEAM_ACCOUNT.uuid)).data?.permissions,
    ).not.toContain(CHAT)
  })
})
