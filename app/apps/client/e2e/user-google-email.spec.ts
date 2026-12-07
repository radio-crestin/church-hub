import {
  type APIRequestContext,
  request as apiRequest,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'
import { SERVER_BASE_URL } from '../playwright.config'

/**
 * A user's linked Google email shows next to their name where users are
 * picked or listed (Settings › Users, the account switcher), but only to an
 * account allowed to see users. The login picker's list
 * (/api/auth/local-users) is public, so it never carries an email for an
 * anonymous caller, on this machine or from the LAN.
 */

interface LocalUser {
  id: number
  name: string
  email?: string | null
}

const SIGNED_OUT = { cookies: [], origins: [] }
const PASSWORD = 'google-email-123'

interface TestUser {
  id: number
  name: string
  email: string
}

async function createUser(
  request: APIRequestContext,
  label: string,
  permissions: string[],
): Promise<TestUser> {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  const name = `${label} ${stamp}`
  const email = `${label.toLowerCase().replace(/\s+/g, '.')}.${stamp}@gmail.com`
  const res = await request.post('/api/users', {
    data: { name, email, permissions, password: PASSWORD },
  })
  expect(res.ok()).toBe(true)
  return { id: (await res.json()).data.user.id as number, name, email }
}

async function localUsers(request: APIRequestContext): Promise<LocalUser[]> {
  const res = await request.get('/api/auth/local-users')
  expect(res.ok()).toBe(true)
  return ((await res.json()) as { data: LocalUser[] }).data
}

/** A request context signed in as `user` (by password, from this machine). */
async function signedInAs(user: TestUser): Promise<APIRequestContext> {
  const context = await apiRequest.newContext({
    baseURL: SERVER_BASE_URL,
    storageState: SIGNED_OUT,
  })
  const res = await context.post('/api/auth/login', {
    data: { userId: user.id, password: PASSWORD },
  })
  expect(res.ok()).toBe(true)
  return context
}

/** A page signed in as `user`, showing the app in English. */
async function pageSignedInAs(browser: Browser, user: TestUser) {
  const context = await browser.newContext({ storageState: SIGNED_OUT })
  const res = await context.request.post('/api/auth/login', {
    data: { userId: user.id, password: PASSWORD },
  })
  expect(res.ok()).toBe(true)
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return { context, page }
}

async function openAccountMenu(page: Page) {
  await page.getByRole('button', { name: 'Account' }).click()
  return page.getByRole('menu')
}

test.describe('A user’s Google email', () => {
  let linked: TestUser
  let viewer: TestUser
  let operator: TestUser

  test.beforeAll(async ({ request }) => {
    linked = await createUser(request, 'Linked', ['songs.view'])
    viewer = await createUser(request, 'Viewer', ['songs.view', 'users.view'])
    operator = await createUser(request, 'Operator', ['songs.view'])
  })

  test.afterAll(async ({ request }) => {
    for (const user of [linked, viewer, operator]) {
      if (user) await request.delete(`/api/users/${user.id}`)
    }
  })

  test('the public picker list never carries emails for an anonymous caller', async ({
    browser,
  }) => {
    // This machine, no session: display surfaces read with every `.view`
    // permission, yet they are nobody and get no emails.
    const local = await apiRequest.newContext({
      baseURL: SERVER_BASE_URL,
      storageState: SIGNED_OUT,
    })
    try {
      const users = await localUsers(local)
      expect(users.some((u) => u.id === linked.id)).toBe(true)
      for (const user of users) expect(user).not.toHaveProperty('email')
    } finally {
      await local.dispose()
    }

    // A device on the church network, no session.
    const remote = await browser.newContext({ storageState: SIGNED_OUT })
    try {
      const res = await remote
        .newPage()
        .then((page) => page.goto(`${lanBaseUrl()}/api/auth/local-users`))
      const users = ((await res?.json()) as { data: LocalUser[] }).data
      expect(users.some((u) => u.id === linked.id)).toBe(true)
      for (const user of users) expect(user).not.toHaveProperty('email')
    } finally {
      await remote.close()
    }
  })

  test('the list carries emails for the super admin and users.view, not for others', async ({
    request,
  }) => {
    const asAdmin = await localUsers(request)
    expect(asAdmin.find((u) => u.id === linked.id)?.email).toBe(linked.email)

    const viewerApi = await signedInAs(viewer)
    const operatorApi = await signedInAs(operator)
    try {
      const asViewer = await localUsers(viewerApi)
      expect(asViewer.find((u) => u.id === linked.id)?.email).toBe(linked.email)

      const asOperator = await localUsers(operatorApi)
      expect(asOperator.some((u) => u.id === linked.id)).toBe(true)
      for (const user of asOperator) expect(user).not.toHaveProperty('email')

      // Each user still gets their own email.
      const me = await (await operatorApi.get('/api/auth/me')).json()
      expect(me.data.email).toBe(operator.email)
    } finally {
      await viewerApi.dispose()
      await operatorApi.dispose()
    }
  })

  test('the super admin sees it in Settings › Users and in the account switcher', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/users')
    const card = page
      .getByTestId('user-card')
      .filter({ has: page.getByRole('heading', { name: linked.name }) })
    await expect(card.getByTestId('user-email')).toHaveText(linked.email)
    await expect(card.getByTestId('user-email')).toHaveAttribute(
      'title',
      `Google account: ${linked.email}`,
    )

    const menu = await openAccountMenu(page)
    const row = menu.getByRole('button', { name: new RegExp(linked.name) })
    await expect(row.getByTestId('user-email')).toHaveText(linked.email)
  })

  test('on a phone a long email is cut short and the card stays on screen', async ({
    page,
    request,
  }) => {
    const long = await createUser(
      request,
      'Ioan Constantinescu Barbulescu cu un nume foarte lung',
      ['songs.view'],
    )
    try {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/settings/users')
      const card = page
        .getByTestId('user-card')
        .filter({ has: page.getByRole('heading', { name: long.name }) })
      const email = card.getByTestId('user-email')
      await expect(email).toHaveText(long.email)
      const fits = await card.evaluate((el) => {
        const text = el.querySelector('[data-testid="user-email"]')
        const menu = el.querySelector('[data-testid="user-menu"]')
        const inside = (node: Element | null) =>
          !!node && node.getBoundingClientRect().right <= window.innerWidth
        return {
          cardInside: inside(el),
          menuInside: inside(menu),
          emailCut: !!text && text.scrollWidth > text.clientWidth,
        }
      })
      expect(fits).toEqual({
        cardInside: true,
        menuInside: true,
        emailCut: true,
      })
    } finally {
      await request.delete(`/api/users/${long.id}`)
    }
  })

  test('another user sees only their own email, never the others’', async ({
    browser,
  }) => {
    const { context, page } = await pageSignedInAs(browser, operator)
    try {
      await page.goto('/')
      const menu = await openAccountMenu(page)
      // Their own, under their name.
      await expect(menu.getByText(operator.email)).toBeVisible()
      // The others are listed by name only.
      const row = menu.getByRole('button', { name: new RegExp(linked.name) })
      await expect(row).toBeVisible()
      await expect(row.getByTestId('user-email')).toHaveCount(0)
      await expect(menu.getByText(linked.email)).toHaveCount(0)
    } finally {
      await context.close()
    }
  })
})
