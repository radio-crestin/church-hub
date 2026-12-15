import type { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type PlaywrightWorkerArgs,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { withDatabase } from './helpers/plain-secrets'
import {
  type DefaultAccount,
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
} from '../../server/src/service/users/defaultAccounts'
import en from '../src/i18n/locales/en/users.json' with { type: 'json' }
import ro from '../src/i18n/locales/ro/users.json' with { type: 'json' }

/**
 * Every desktop app starts with two passwordless accounts for the
 * congregation's phones and links: "Public" sees the songs and the Bible,
 * "Worship team" the presentations too, and nothing else. Each is seeded
 * once per database, named in the app's language, under the same sync uuid
 * on every install, so a church's PCs share one; one the admin deleted
 * stays deleted. A first start still opens straight as the admin. On a
 * fresh install of its own (an ExtraServer, in Romanian like every new
 * install), so the suite's server keeps its users.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

interface ListedUser {
  id: number
  name: string
  isActive: boolean
  isSuperAdmin: boolean
  hasPassword: boolean
  permissions: string[]
}

const ACCOUNTS = [
  { account: PUBLIC_ACCOUNT, name: ro.defaultAccounts.public },
  { account: WORSHIP_TEAM_ACCOUNT, name: ro.defaultAccounts.worship_team },
]
const PUBLIC_NAME = ro.defaultAccounts.public
const WORSHIP_TEAM_NAME = ro.defaultAccounts.worship_team

const pc = new ExtraServer()
let api: APIRequestContext

const sorted = (items: readonly string[]) => [...items].sort()

async function usersNamed(name: string): Promise<ListedUser[]> {
  const users = (await (await api.get('/api/users')).json())
    .data as ListedUser[]
  return users.filter((user) => user.name === name)
}

async function userId(name: string): Promise<number> {
  const [user] = await usersNamed(name)
  expect(user, name).toBeTruthy()
  return user.id
}

function nameInDatabase(account: DefaultAccount): string | undefined {
  return withDatabase(
    pc.databasePath,
    (db) =>
      (
        db.prepare('SELECT name FROM users WHERE uuid = ?').get(account.uuid) as
          | { name: string }
          | undefined
      )?.name,
  )
}

/** A browser that never signed in on this install. */
async function freshContext(browser: Browser) {
  return browser.newContext({
    baseURL: pc.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

/** A request context signed in as the account named `name`. */
async function signedInAs(
  playwright: PlaywrightWorkerArgs['playwright'],
  name: string,
) {
  const guest = await playwright.request.newContext({ baseURL: pc.baseURL })
  const login = await guest.post('/api/auth/login', {
    data: { userId: await userId(name) },
  })
  expect(login.ok()).toBe(true)
  return guest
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

test('Public and Worship team are passwordless, and each opens, sees and writes only its pages', async ({
  playwright,
  browser,
}) => {
  await test.step('a new install has Public and Worship team, passwordless, named in its language', async () => {
    for (const { account, name } of ACCOUNTS) {
      const [user, ...others] = await usersNamed(name)
      expect(others, name).toEqual([])
      expect(user.isActive).toBe(true)
      expect(user.isSuperAdmin).toBe(false)
      expect(user.hasPassword).toBe(false)
      expect(sorted(user.permissions)).toEqual(sorted(account.permissions))
      // One sync identity on every install: a church's devices share it.
      expect(nameInDatabase(account)).toBe(name)
    }
    const listed = (await (await api.get('/api/auth/local-users')).json())
      .data as { name: string; isDefaultAccount: boolean }[]
    expect(
      sorted(
        listed
          .filter((entry) => entry.isDefaultAccount)
          .map((entry) => entry.name),
      ),
    ).toEqual(sorted([PUBLIC_NAME, WORSHIP_TEAM_NAME]))
  })
  await test.step('signed in as Public, the songs and the Bible open and everything else is refused', async () => {
    const guest = await signedInAs(playwright, PUBLIC_NAME)
    try {
      const me = (await (await guest.get('/api/auth/me')).json()).data
      expect(me.isApp).toBe(false)
      expect(sorted(me.permissions)).toEqual(sorted(PUBLIC_ACCOUNT.permissions))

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
  await test.step('signed in as Worship team, the presentations open too, and only they can be written', async () => {
    const guest = await signedInAs(playwright, WORSHIP_TEAM_NAME)
    try {
      const me = (await (await guest.get('/api/auth/me')).json()).data
      expect(me.isApp).toBe(false)
      expect(sorted(me.permissions)).toEqual(
        sorted(WORSHIP_TEAM_ACCOUNT.permissions),
      )

      expect((await guest.get('/api/schedules')).status()).toBe(200)
      expect((await guest.get('/api/songs?limit=1')).status()).toBe(200)
      expect((await guest.get('/api/bible/translations')).status()).toBe(200)
      expect((await guest.get('/api/users')).status()).toBe(403)
      expect(
        (await guest.get('/api/settings/app_settings/appearance')).status(),
      ).toBe(403)
      // Presentations they make (worship-team-read-only.api.spec); songs not.
      const song = await guest.post('/api/songs', {
        data: {
          title: `E2E Worship team may not add ${Date.now()}`,
          slides: [],
        },
      })
      expect(song.status()).toBe(403)
    } finally {
      await guest.dispose()
    }
  })
  await test.step('each sees only its pages in the navigation', async () => {
    const pages = [
      {
        name: PUBLIC_NAME,
        shown: ['songs', 'bible'],
        hidden: ['schedules', 'present', 'gallery'],
      },
      {
        // The control room too, to follow the screens.
        name: WORSHIP_TEAM_NAME,
        shown: ['songs', 'bible', 'schedules', 'present'],
        hidden: [],
      },
    ]
    for (const { name, shown, hidden } of pages) {
      const context = await freshContext(browser)
      try {
        const page = await context.newPage()
        const login = await page.request.post('/api/auth/login', {
          data: { userId: await userId(name) },
        })
        expect(login.ok()).toBe(true)
        await page.goto('/songs')

        for (const id of shown) {
          await expect(
            page.getByTestId(`sidebar-link-${id}`),
            name,
          ).toBeVisible()
        }
        for (const id of [...hidden, 'settings']) {
          await expect(
            page.getByTestId(`sidebar-link-${id}`),
            name,
          ).toHaveCount(0)
        }
      } finally {
        await context.close()
      }
    }
  })
})

test('a first start opens as the admin and names the accounts; the seed runs once and updates bring what is missing once', async ({
  browser,
}) => {
  await test.step('a first start opens as the admin and names the accounts in the chosen language', async () => {
    await test.step('a first start still opens straight as the admin, without the account picker', async () => {
      const context = await freshContext(browser)
      try {
        const page = await context.newPage()
        await page.goto('/')

        await expect(page.getByTestId('sidebar-link-present')).toBeVisible({
          timeout: 30_000,
        })
        const me = await page.evaluate(() =>
          fetch('/api/auth/me', { credentials: 'include' }).then((r) =>
            r.json(),
          ),
        )
        expect(me.data?.isApp).toBe(true)
      } finally {
        await context.close()
      }
    })
    await test.step('choosing the language at first start names them in it, unless the admin renamed one', async () => {
      // The first-run setup asks for the language after the seed named them.
      await chooseLanguage('en')
      expect(nameInDatabase(WORSHIP_TEAM_ACCOUNT)).toBe(
        en.defaultAccounts.worship_team,
      )
      expect(nameInDatabase(PUBLIC_ACCOUNT)).toBe(en.defaultAccounts.public)
      await chooseLanguage('ro')
      expect(nameInDatabase(WORSHIP_TEAM_ACCOUNT)).toBe(WORSHIP_TEAM_NAME)

      // A name the admin chose is theirs, whatever the language.
      const id = await userId(WORSHIP_TEAM_NAME)
      const rename = (name: string) =>
        api.put(`/api/users/${id}`, { data: { name } })
      expect((await rename('Corul')).ok()).toBe(true)
      await chooseLanguage('en')
      expect(nameInDatabase(WORSHIP_TEAM_ACCOUNT)).toBe('Corul')
      await chooseLanguage('ro')
      expect((await rename(WORSHIP_TEAM_NAME)).ok()).toBe(true)
    })
  })
  await test.step('the seed runs once; a deleted account stays deleted; an update brings a missing account and the screens once', async () => {
    await test.step('the seed runs once, and a deleted account stays deleted', async () => {
      await restartPc()
      for (const { name } of ACCOUNTS)
        expect(await usersNamed(name)).toHaveLength(1)

      for (const { name } of ACCOUNTS) {
        expect(
          (await api.delete(`/api/users/${await userId(name)}`)).ok(),
        ).toBe(true)
      }
      await restartPc()
      for (const { name } of ACCOUNTS)
        expect(await usersNamed(name)).toEqual([])

      // A database that never recorded the seeds (an older version's) but saw
      // the accounts deleted: they are not made again either.
      await restartPc((db) =>
        db
          .prepare("DELETE FROM seeded_defaults WHERE item LIKE 'user:%'")
          .run(),
      )
      for (const { name } of ACCOUNTS)
        expect(await usersNamed(name)).toEqual([])
    })
    await test.step('an update brings a missing account once, named in the app language of the day', async () => {
      // The database as a version without Worship team left it, its app now
      // in English.
      await restartPc((db) => {
        db.prepare(
          "UPDATE app_settings SET value = 'en' WHERE key = 'language'",
        ).run()
        db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(
          `user:${WORSHIP_TEAM_ACCOUNT.key}`,
        )
        db.prepare('DELETE FROM sync_tombstones WHERE entity_uuid = ?').run(
          WORSHIP_TEAM_ACCOUNT.uuid,
        )
      })

      const [user, ...others] = await usersNamed(
        en.defaultAccounts.worship_team,
      )
      expect(others).toEqual([])
      expect(sorted(user.permissions)).toEqual(
        sorted(WORSHIP_TEAM_ACCOUNT.permissions),
      )
      expect(nameInDatabase(WORSHIP_TEAM_ACCOUNT)).toBe(
        en.defaultAccounts.worship_team,
      )
      expect(await usersNamed(PUBLIC_NAME)).toEqual([])
    })
    await test.step('an update gives Worship team the screens once; one the church took away stays away', async () => {
      // A version before the screens: the update grants them.
      await restartPc((db) => takeScreens(db, { neverGranted: true }))
      expect(sorted(await worshipTeamPermissions())).toEqual(
        sorted(WORSHIP_TEAM_ACCOUNT.permissions),
      )

      // The church took them away afterwards: a restart doesn't bring them back.
      await restartPc((db) => takeScreens(db))
      const kept = await worshipTeamPermissions()
      for (const permission of SCREEN_PERMISSIONS) {
        expect(kept).not.toContain(permission)
      }
    })
  })
})

async function chooseLanguage(language: 'en' | 'ro') {
  const saved = await api.post('/api/settings/app_settings', {
    data: { key: 'language', value: language },
  })
  expect(saved.ok()).toBe(true)
}

/** The screens, which an update gave Worship team. */
const SCREEN_PERMISSIONS = ['control_room.view', 'displays.view']

function worshipTeamId(db: DatabaseSync): number {
  return (
    db
      .prepare('SELECT id FROM users WHERE uuid = ?')
      .get(WORSHIP_TEAM_ACCOUNT.uuid) as { id: number }
  ).id
}

/** Worship team without the screens, as the church left it or an older version did. */
function takeScreens(db: DatabaseSync, { neverGranted = false } = {}) {
  // An older version's, not an edit: the sync triggers stay quiet.
  if (neverGranted) db.exec('UPDATE sync_state SET applying = 1 WHERE id = 1')
  const id = worshipTeamId(db)
  for (const permission of SCREEN_PERMISSIONS) {
    db.prepare(
      'DELETE FROM user_permissions WHERE user_id = ? AND permission = ?',
    ).run(id, permission)
    if (neverGranted) {
      db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(
        `user_permission:${WORSHIP_TEAM_ACCOUNT.key}:${permission}`,
      )
    }
  }
  db.exec('UPDATE sync_state SET applying = 0 WHERE id = 1')
}

async function worshipTeamPermissions(): Promise<string[]> {
  const [user] = await usersNamed(en.defaultAccounts.worship_team)
  return user.permissions
}
