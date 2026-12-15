import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { withDatabase } from './helpers/plain-secrets'
import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * Messages are for the Worship team account and whoever runs the projection:
 * a new install gives them `chat.use`, and an install from before the chat
 * gets it once on its update; one the church took away stays away. Messages
 * older than 30 days are deleted at start (and daily). On an install of its
 * own (an ExtraServer), restarted between steps.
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

test('an old install gets the chat once, and messages older than 30 days go at start', async ({}) => {
  await test.step('an install from before the chat gives it to Worship team and the presenters, once', async () => {
    expect(await permissionsOf(worshipTeamId())).toContain('chat.use')
    const presenter = await addUser([
      'control_room.view',
      'control_room.control',
    ])
    const viewer = await addUser(['control_room.view', 'songs.view'])

    // The database as a version without the chat left it.
    // (No edit of its own: the sync triggers stay quiet.)
    await restartPc((db) => {
      db.exec('UPDATE sync_state SET applying = 1 WHERE id = 1')
      db.prepare(
        "DELETE FROM user_permissions WHERE permission = 'chat.use'",
      ).run()
      for (const item of CHAT_ITEMS)
        db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(item)
      db.exec('UPDATE sync_state SET applying = 0 WHERE id = 1')
    })
    expect(await permissionsOf(worshipTeamId())).toContain('chat.use')
    expect(await permissionsOf(presenter)).toContain('chat.use')
    expect(await permissionsOf(viewer)).not.toContain('chat.use')

    // The church takes it away again: the next start leaves it so.
    await restartPc((db) =>
      db
        .prepare("DELETE FROM user_permissions WHERE permission = 'chat.use'")
        .run(),
    )
    expect(await permissionsOf(worshipTeamId())).not.toContain('chat.use')
    expect(await permissionsOf(presenter)).not.toContain('chat.use')
  })
  await test.step('messages older than 30 days are deleted at start', async () => {
    const now = Date.now()
    await restartPc((db) => {
      const insert = db.prepare(
        `INSERT INTO chat_messages (sender_id, sender_name, text, created_at)
         VALUES (NULL, '', ?, ?)`,
      )
      insert.run('From last month', now - 31 * DAY_MS)
      insert.run('From yesterday', now - DAY_MS)
    })
    const kept = withDatabase(pc.databasePath, (db) =>
      db.prepare('SELECT text FROM chat_messages ORDER BY id').all(),
    )
    expect(kept).toEqual([{ text: 'From yesterday' }])

    const listed = (await (await api.get('/api/chat/messages')).json()).data
    expect(listed.map((m: { text: string }) => m.text)).toEqual([
      'From yesterday',
    ])
  })
})
