import {
  type APIRequestContext,
  type Browser,
  expect,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { withDatabase } from './helpers/plain-secrets'
import {
  PUBLIC_USER_NAME,
  PUBLIC_USER_UUID,
} from '../../server/src/service/users/publicUser'

/**
 * Every desktop app starts with a passwordless "Public" user that sees the
 * songs and the Bible, and nothing else: a phone or a link a church hands
 * the congregation signs in as it. It is seeded once per database, under
 * the same sync uuid on every install, so a church's PCs share one; one the
 * admin deleted stays deleted. A first start still opens straight as the
 * admin. On a fresh install of its own (an ExtraServer), so the suite's
 * server keeps its users.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const SONGS_AND_BIBLE = ['bible.view', 'songs.view']

interface ListedUser {
  id: number
  name: string
  isActive: boolean
  isSuperAdmin: boolean
  hasPassword: boolean
  permissions: string[]
}

const pc = new ExtraServer()
let api: APIRequestContext

async function publicUsers(): Promise<ListedUser[]> {
  const users = (await (await api.get('/api/users')).json())
    .data as ListedUser[]
  return users.filter((user) => user.name === PUBLIC_USER_NAME)
}

async function publicUserId(): Promise<number> {
  const [user] = await publicUsers()
  expect(user, 'the Public user').toBeTruthy()
  return user.id
}

/** A browser that never signed in on this install. */
async function freshContext(browser: Browser) {
  return browser.newContext({
    baseURL: pc.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

async function restartPc(edit?: Parameters<typeof withDatabase>[1]) {
  await api.dispose()
  await pc.stop()
  if (edit) withDatabase(pc.databasePath, edit)
  await pc.start()
  api = await pc.adminRequest()
}

test.beforeAll(async () => {
  await pc.start()
  api = await pc.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await pc.dispose()
})

test('a new install has a passwordless Public user with only the songs and the Bible', async () => {
  const [user, ...others] = await publicUsers()

  expect(others).toEqual([])
  expect(user.isActive).toBe(true)
  expect(user.isSuperAdmin).toBe(false)
  expect(user.hasPassword).toBe(false)
  expect([...user.permissions].sort()).toEqual(SONGS_AND_BIBLE)
  const listed = (await (await api.get('/api/auth/local-users')).json())
    .data as { name: string; isPublic: boolean; isSuperAdmin: boolean }[]
  expect(
    listed.filter((entry) => entry.isPublic).map((entry) => entry.name),
  ).toEqual([PUBLIC_USER_NAME])
  // One sync identity on every install: a church's devices share it.
  const uuid = withDatabase(
    pc.databasePath,
    (db) =>
      (
        db.prepare('SELECT uuid FROM users WHERE id = ?').get(user.id) as {
          uuid: string
        }
      ).uuid,
  )
  expect(uuid).toBe(PUBLIC_USER_UUID)
})

test('signed in as Public, the songs and the Bible open and everything else is refused', async ({
  playwright,
}) => {
  const guest = await playwright.request.newContext({ baseURL: pc.baseURL })
  try {
    const login = await guest.post('/api/auth/login', {
      data: { userId: await publicUserId() },
    })
    expect(login.ok()).toBe(true)
    const me = (await (await guest.get('/api/auth/me')).json()).data
    expect(me.isApp).toBe(false)
    expect([...me.permissions].sort()).toEqual(SONGS_AND_BIBLE)

    expect((await guest.get('/api/songs?limit=1')).status()).toBe(200)
    expect((await guest.get('/api/bible/translations')).status()).toBe(200)
    expect((await guest.get('/api/schedules')).status()).toBe(403)
    expect((await guest.get('/api/users')).status()).toBe(403)
    expect(
      (await guest.get('/api/settings/app_settings/appearance')).status(),
    ).toBe(403)
    const edit = await guest.post('/api/songs', {
      data: { title: `E2E Public may not add ${Date.now()}`, slides: [] },
    })
    expect(edit.status()).toBe(403)
  } finally {
    await guest.dispose()
  }
})

test('Public sees only Songs and Bible in the navigation', async ({
  browser,
}) => {
  const context = await freshContext(browser)
  try {
    const page = await context.newPage()
    const login = await page.request.post('/api/auth/login', {
      data: { userId: await publicUserId() },
    })
    expect(login.ok()).toBe(true)
    await page.goto('/songs')

    await expect(page.getByTestId('sidebar-link-songs')).toBeVisible()
    await expect(page.getByTestId('sidebar-link-bible')).toBeVisible()
    for (const hidden of ['present', 'schedules', 'gallery', 'settings']) {
      await expect(page.getByTestId(`sidebar-link-${hidden}`)).toHaveCount(0)
    }
  } finally {
    await context.close()
  }
})

test('a first start still opens straight as the admin, without the account picker', async ({
  browser,
}) => {
  const context = await freshContext(browser)
  try {
    const page = await context.newPage()
    await page.goto('/')

    await expect(page.getByTestId('sidebar-link-present')).toBeVisible({
      timeout: 30_000,
    })
    const me = await page.evaluate(() =>
      fetch('/api/auth/me', { credentials: 'include' }).then((r) => r.json()),
    )
    expect(me.data?.isApp).toBe(true)
  } finally {
    await context.close()
  }
})

test('the seed runs once, and a deleted Public user stays deleted', async () => {
  await restartPc()
  expect(await publicUsers()).toHaveLength(1)

  const removed = await api.delete(`/api/users/${await publicUserId()}`)
  expect(removed.ok()).toBe(true)
  await restartPc()
  expect(await publicUsers()).toEqual([])

  // A database that never recorded the seed (an older version's) but saw
  // the account deleted: it is not made again either.
  await restartPc((db) =>
    db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run('user:public'),
  )
  expect(await publicUsers()).toEqual([])
})
