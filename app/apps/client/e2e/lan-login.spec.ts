import {
  request as apiRequest,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'
import { SERVER_BASE_URL } from '../playwright.config'

/**
 * Signing in from another device on the church network (T-167). A browser
 * that loads Church Hub by the PC's LAN address (not localhost) must be able
 * to sign in and use /present:
 * - an account with a password, by its password;
 * - a passwordless account (the super admin is one on a fresh install), by
 *   the pairing code the desktop app shows on the Church Hub computer; a wrong
 *   code is refused.
 * The `page` fixture (localhost, signed in as the super admin) plays the
 * desktop app.
 */

interface LocalUser {
  id: number
  name: string
  isSuperAdmin: boolean
}

const PASSWORD = 'lan-login-123'

async function openLoginFromLan(page: Page) {
  // The shipped fixtures save Romanian; the assertions read English.
  await setAppLanguage(page, 'en')
  await page.goto(`${lanBaseUrl()}/present`)
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible()
}

async function expectSignedInOnPresent(page: Page, name: string) {
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeHidden()
  await expect(page).toHaveURL(/\/present/)
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { data } = await (await fetch('/api/auth/me')).json()
        return (data as { name: string } | null)?.name
      }),
    )
    .toBe(name)
}

test.describe('Login from the LAN', () => {
  test("LAN sign-in takes a password or the desktop's code, never a Host of localhost", async ({
    browser,
    request,
    page: desktop,
  }) => {
    await test.step("a LAN device signs in with a password, or with the desktop's code for a passwordless account", async () => {
      await test.step('an account with a password signs in by the PC address', async () => {
        const name = `LAN user ${Date.now()}`
        const created = await request.post('/api/users', {
          data: {
            name,
            permissions: ['songs.view', 'control_room.view'],
            password: PASSWORD,
          },
        })
        expect(created.ok()).toBe(true)
        const userId = (await created.json()).data.user.id as number

        const remote = await browser.newContext({
          storageState: { cookies: [], origins: [] },
        })
        const page = await remote.newPage()
        try {
          await openLoginFromLan(page)
          await page.getByRole('button', { name: new RegExp(name) }).click()
          await page.locator('#login-password').fill(PASSWORD)
          await page.getByRole('button', { name: 'Sign in' }).click()
          await expectSignedInOnPresent(page, name)
        } finally {
          await remote.close()
          await request.delete(`/api/users/${userId}`)
        }
      })
      await test.step('switching to a passwordless account from the account menu asks for the code the desktop app shows', async () => {
        const users = (
          (await (await request.get('/api/auth/local-users')).json()) as {
            data: LocalUser[]
          }
        ).data
        const superAdmin = users.find((u) => u.isSuperAdmin) as LocalUser
        const name = `LAN switcher ${Date.now()}`
        const created = await request.post('/api/users', {
          data: {
            name,
            permissions: ['songs.view', 'control_room.view'],
            password: PASSWORD,
          },
        })
        const userId = (await created.json()).data.user.id as number

        await setAppLanguage(desktop, 'en')
        await desktop.goto('/')
        await expect(
          desktop.getByRole('heading', { name: 'Welcome' }),
        ).toBeHidden()

        const remote = await browser.newContext({
          storageState: { cookies: [], origins: [] },
        })
        const page = await remote.newPage()
        try {
          await openLoginFromLan(page)
          await page.getByRole('button', { name: new RegExp(name) }).click()
          await page.locator('#login-password').fill(PASSWORD)
          await page.getByRole('button', { name: 'Sign in' }).click()
          await expectSignedInOnPresent(page, name)

          await page.getByRole('button', { name: 'Account' }).click()
          const menu = page.getByRole('menu')
          await menu.getByRole('button', { name: superAdmin.name }).click()
          await expect(menu).toContainText('Look for a 6-digit code')
          const shown = desktop.getByTestId('login-pairing-code')
          await expect(shown).toHaveText(/^\d{6}$/)
          await menu
            .getByTestId('account-menu-secret')
            .fill((await shown.textContent()) as string)
          await menu.getByRole('button', { name: 'Sign in' }).click()
          await expectSignedInOnPresent(page, superAdmin.name)
        } finally {
          await remote.close()
          await request.delete(`/api/users/${userId}`)
        }
      })
    })
    await test.step("the super admin signs in from the LAN only with the desktop's code; a Host of localhost makes nothing local", async () => {
      await test.step('the super admin signs in with the code the desktop app shows; a wrong code is refused', async () => {
        const users = (
          (await (await request.get('/api/auth/local-users')).json()) as {
            data: LocalUser[]
          }
        ).data
        const superAdmin = users.find((u) => u.isSuperAdmin) as LocalUser

        // The desktop app, signed in on the Church Hub computer.
        await setAppLanguage(desktop, 'en')
        await desktop.goto('/')
        await expect(
          desktop.getByRole('heading', { name: 'Welcome' }),
        ).toBeHidden()

        const remote = await browser.newContext({
          storageState: { cookies: [], origins: [] },
        })
        const page = await remote.newPage()
        try {
          await openLoginFromLan(page)
          // The only account, it skips the picker and asks for the code at once.
          const pairing = page.getByText('Sign-in code')
          const pick = page
            .getByRole('button', { name: new RegExp(superAdmin.name) })
            .first()
          await expect(pairing.or(pick).first()).toBeVisible()
          if (!(await pairing.isVisible())) await pick.click()
          await expect(pairing).toBeVisible()

          const shown = desktop.getByTestId('login-pairing-code')
          await expect(shown).toHaveText(/^\d{6}$/)
          const code = (await shown.textContent()) as string
          const wrong = `${(Number(code[0]) + 1) % 10}${code.slice(1)}`

          await page.locator('#login-password').fill(wrong)
          await page.getByRole('button', { name: 'Sign in' }).click()
          await expect(page.getByRole('alert')).toContainText(
            'Wrong or expired',
          )
          await expect(
            page.getByRole('heading', { name: 'Welcome' }),
          ).toBeVisible()

          await page.locator('#login-password').fill(code)
          await page.getByRole('button', { name: 'Sign in' }).click()
          await expectSignedInOnPresent(page, superAdmin.name)
          // Used: the desktop app hides it.
          await expect(shown).toBeHidden()
        } finally {
          await remote.close()
        }
      })
      await test.step('a Host header of localhost does not make a LAN request local', async () => {
        const users = (
          (await (await request.get('/api/auth/local-users')).json()) as {
            data: LocalUser[]
          }
        ).data
        const superAdmin = users.find((u) => u.isSuperAdmin) as LocalUser

        // Node's client sends any Host header (browsers and fetch refuse).
        const res = await rawRequest(lanBaseUrl(), '/api/auth/login', {
          method: 'POST',
          headers: {
            Host: 'localhost',
            Origin: 'https://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ userId: superAdmin.id }),
        })
        expect(res.status).toBe(401)
        expect(JSON.parse(res.body).error).toBe('pairing_required')
        expect(res.headers['set-cookie']).toBeUndefined()
      })
    })
  })

  test('ten wrong passwords from another device make the account wait; the desktop never waits', async ({
    browser,
    request,
  }) => {
    const name = `LAN guessed ${Date.now()}`
    const created = await request.post('/api/users', {
      data: { name, permissions: ['songs.view'], password: PASSWORD },
    })
    const userId = (await created.json()).data.user.id as number
    const remote = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const page = await remote.newPage()
    try {
      await openLoginFromLan(page)
      const statuses = await page.evaluate(async (userId) => {
        const tries: number[] = []
        for (let i = 0; i < 10; i++) {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId, password: `guess-${i}` }),
          })
          tries.push(res.status)
        }
        return tries
      }, userId)
      expect(statuses).toEqual(Array(10).fill(401))

      // Now even the right password waits, and the screen says why.
      await page.getByRole('button', { name: new RegExp(name) }).click()
      await page.locator('#login-password').fill(PASSWORD)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('alert')).toHaveText(
        'Too many failed attempts. Wait a few minutes and try again.',
      )

      // The desktop app (this machine) is never held up.
      const desktop = await apiRequest.newContext({ baseURL: SERVER_BASE_URL })
      const signedIn = await desktop.post('/api/auth/login', {
        data: { userId, password: PASSWORD },
      })
      expect(signedIn.status()).toBe(200)
      await desktop.dispose()
    } finally {
      await remote.close()
      await request.delete(`/api/users/${userId}`)
    }
  })
})
