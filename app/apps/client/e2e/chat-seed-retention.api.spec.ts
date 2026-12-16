import { type APIRequestContext, expect, test } from '@playwright/test'

import { asOlderVersion } from './helpers/as-older-version'
import { ExtraServer } from './helpers/extra-server'
import { withDatabase } from './helpers/plain-secrets'
import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * Messages are for the Worship team account and whoever runs the projection:
 * a new install gives them `chat.use`, and an install from before the chat
 * gets it once on its update; one the church took away stays away. Messages
 * older than 30 days, and expired guest links, are deleted at start (and
 * daily). Messages from before the rooms go to General, and the last room
 * stays. On an install of its own (an ExtraServer), restarted twice: as an
 * update from before the chat, then with everything a later start cleans.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const DAY_MS = 24 * 60 * 60 * 1000
const CHAT_ITEMS = [
  `user_permission:${WORSHIP_TEAM_ACCOUNT.key}:chat.use`,
  'user_permission:presenters:chat.use',
]

const pc = new ExtraServer()
let api: APIRequestContext

async function permissionsOf(userId: number): Promise<string[]> {
  const users = (await (await api.get('/api/users')).json()).data as {
    id: number
    permissions: string[]
  }[]
  return users.find((user) => user.id === userId)?.permissions ?? []
}

function worshipTeamId(): number {
  return withDatabase(
    pc.databasePath,
    (db) =>
      (
        db
          .prepare('SELECT id FROM users WHERE uuid = ?')
          .get(WORSHIP_TEAM_ACCOUNT.uuid) as { id: number }
      ).id,
  )
}

async function restartPc(edit?: Parameters<typeof withDatabase>[1]) {
  await api.dispose()
  await pc.stop()
  if (edit) withDatabase(pc.databasePath, edit)
  await pc.start()
  api = await pc.adminRequest()
}

async function firstRoomId(): Promise<number> {
  const rooms = (await (await api.get('/api/chat/rooms')).json()).data
  return rooms[0].id
}

async function addUser(permissions: string[]): Promise<number> {
  const created = await api.post('/api/users', {
    data: { name: `E2E ${permissions.join(' ')}`, permissions },
  })
  expect(created.ok()).toBe(true)
  return (await created.json()).data.user.id
}

test.beforeAll(async () => {
  await pc.start()
  api = await pc.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await pc.dispose()
})

test('an old install gets the chat once; a start drops old messages and expired links; the last room stays', async () => {
  let presenter = 0
  await test.step('an install from before the chat gives it to Worship team and the presenters, once', async () => {
    expect(await permissionsOf(worshipTeamId())).toContain('chat.use')
    presenter = await addUser(['control_room.view', 'control_room.control'])
    const viewer = await addUser(['control_room.view', 'songs.view'])

    // The database as a version without the chat left it.
    await restartPc((db) =>
      asOlderVersion(db, () => {
        db.prepare(
          "DELETE FROM user_permissions WHERE permission = 'chat.use'",
        ).run()
        for (const item of CHAT_ITEMS)
          db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(item)
      }),
    )
    expect(await permissionsOf(worshipTeamId())).toContain('chat.use')
    expect(await permissionsOf(presenter)).toContain('chat.use')
    expect(await permissionsOf(viewer)).not.toContain('chat.use')
  })

  await test.step('the Admin role manages the messages; Worship team only uses them', async () => {
    const roles = (await (await api.get('/api/roles')).json()).data as {
      name: string
      permissions: string[]
    }[]
    const admin = roles.find((role) => role.name === 'admin')
    expect(admin?.permissions).toContain('chat.manage')
    expect(await permissionsOf(worshipTeamId())).not.toContain('chat.manage')
  })

  await test.step('the next start keeps chat.use away once the church took it, and drops messages older than 30 days and expired guest links', async () => {
    const general = await firstRoomId()
    const made = (
      await (await api.post(`/api/chat/rooms/${general}/links`)).json()
    ).data as { id: string; token: string }
    const guestRoom = () =>
      api.get('/api/chat/guest/room', {
        headers: { 'X-User-Auth': made.token },
      })
    expect((await guestRoom()).status()).toBe(200)
    withDatabase(pc.databasePath, (db) =>
      db
        .prepare('UPDATE chat_links SET expires_at = ? WHERE id = ?')
        .run(Date.now() - 1000, made.id),
    )
    expect((await guestRoom()).status()).toBe(401)
    const links = (
      await (await api.get(`/api/chat/rooms/${general}/links`)).json()
    ).data as { id: string }[]
    expect(links.map((link) => link.id)).not.toContain(made.id)

    const now = Date.now()
    await restartPc((db) => {
      // The church takes the chat away.
      db.prepare(
        "DELETE FROM user_permissions WHERE permission = 'chat.use'",
      ).run()
      // Messages from before the rooms, one of them too old to keep.
      const insert = db.prepare(
        `INSERT INTO chat_messages (sender_id, sender_name, text, created_at)
         VALUES (NULL, '', ?, ?)`,
      )
      insert.run('From last month', now - 31 * DAY_MS)
      insert.run('From yesterday', now - DAY_MS)
    })
    expect(await permissionsOf(worshipTeamId())).not.toContain('chat.use')
    expect(await permissionsOf(presenter)).not.toContain('chat.use')

    const kept = withDatabase(pc.databasePath, (db) =>
      db.prepare('SELECT text FROM chat_messages ORDER BY id').all(),
    )
    expect(kept).toEqual([{ text: 'From yesterday' }])
    // The message without a room (as before rooms) is General's.
    const listed = (
      await (await api.get(`/api/chat/rooms/${general}/messages`)).json()
    ).data
    expect(listed.map((m: { text: string }) => m.text)).toEqual([
      'From yesterday',
    ])
    const orphans = withDatabase(pc.databasePath, (db) =>
      db
        .prepare(
          'SELECT COUNT(*) AS n FROM chat_messages WHERE room_id IS NULL',
        )
        .get(),
    )
    expect(orphans).toEqual({ n: 0 })

    const keptLink = withDatabase(pc.databasePath, (db) =>
      db
        .prepare('SELECT COUNT(*) AS n FROM chat_links WHERE id = ?')
        .get(made.id),
    )
    expect(keptLink).toEqual({ n: 0 })
    // Only its hash was ever kept.
    const stored = withDatabase(pc.databasePath, (db) =>
      db.prepare('SELECT * FROM chat_links').all(),
    )
    expect(JSON.stringify(stored)).not.toContain(made.token)
  })

  await test.step('the last room stays', async () => {
    const rooms = (await (await api.get('/api/chat/rooms')).json()).data as {
      id: number
      name: string
    }[]
    expect(rooms.map((room) => room.name)).toEqual(['General'])
    const refused = await api.delete(`/api/chat/rooms/${rooms[0].id}`)
    expect(refused.status()).toBe(409)
    const youth = (
      await (
        await api.post('/api/chat/rooms', { data: { name: 'Youth' } })
      ).json()
    ).data
    // With another room, General may go too; Youth then stays.
    expect((await api.delete(`/api/chat/rooms/${rooms[0].id}`)).status()).toBe(
      200,
    )
    expect((await api.delete(`/api/chat/rooms/${youth.id}`)).status()).toBe(409)
  })
})
