import {
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { createUser } from './helpers/mixing-user'
import { PublicAppServer } from './helpers/public-app'
import { setRemoteAccess } from './helpers/set-remote-access'
import { startSignalingRelay } from './helpers/signaling-relay'
import { pageApi } from './helpers/web-app'
import { PUBLIC_APP_URL } from '../playwright.config'

/**
 * A phone connected by the code on Settings › Phones (CH-443): it opens the
 * hub's page, encrypted end to end to the computer whose certificate the
 * code names, and is signed in. The day the church has no internet it opens
 * the same way, over the church's own network; it never connects to another
 * computer in its place.
 */

const PASSWORD = 'e2e-agents-123'

test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const hub = new PublicAppServer()
let stopRelay = async () => {}
let userId = 0

test.describe.configure({ mode: 'serial', timeout: 150_000 })

test.beforeAll(async ({ request }) => {
  // The hub's page is built here when its sources changed.
  test.setTimeout(300_000)
  await hub.start()
  stopRelay = await startSignalingRelay(undefined, PUBLIC_APP_URL)
  userId = await createUser(request, [
    'songs.view',
    'control_room.view',
    'mixing.view',
    'mixing.terminals_watch',
  ])
})

test.afterAll(async ({ request }) => {
  await setRemoteAccess(request, false)
  await request.delete(`/api/users/${userId}`)
  await stopRelay()
  await hub.stop()
})

/** The address in the code the computer shows for the account. */
async function codeOnComputer(page: Page): Promise<string> {
  await setAppLanguage(page, 'en')
  await page.goto('/settings/phones')
  await page.getByTestId('phone-account').click()
  await page
    .locator(`[data-testid="phone-account-option"][data-value="${userId}"]`)
    .click()
  const code = page.getByTestId('pairing-qr')
  // Once the computer reaches the relay (again): until then, the network's.
  await expect(code).toHaveAttribute('data-url', /\/pair#/, {
    timeout: 60_000,
  })
  return (await code.getAttribute('data-url')) as string
}

async function phone(browser: Browser) {
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-US',
    storageState: { cookies: [], origins: [] },
  })
  return { context, page: await context.newPage() }
}

/** Who the phone's page is signed in as on the computer. */
async function signedInAs(page: Page): Promise<number | null | undefined> {
  const { status, json } = await pageApi(page, 'GET', '/api/auth/me')
  if (status !== 200) return undefined
  return (json?.data as { id: number } | null)?.id ?? null
}

test('the code signs the phone in through the encrypted link; with no internet it opens again by itself', async ({
  page: computer,
  browser,
}) => {
  const code = await codeOnComputer(computer)
  // The sign-in is in the part of the address no browser sends.
  expect(new URL(code).origin).toBe(new URL(PUBLIC_APP_URL).origin)
  expect(new URL(code).search).toBe('')

  const { context, page } = await phone(browser)
  try {
    await page.goto(code)
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
    expect(page.url()).toMatch(/\/pc\/[a-z0-9]{12}\//)
    expect(page.url()).not.toContain('#t=')
    // The menu says who is signed in, not that nobody is.
    await page.getByTestId('phone-menu-button').click()
    await expect(
      page.getByRole('button', { name: /^(Account|Cont)$/ }),
    ).toContainText('E2E Agents')
    await page.keyboard.press('Escape')
    // Its page is the hub's own: a terminal may open on it.
    const terminals = await pageApi(page, 'GET', '/api/mixing/terminals')
    expect(terminals.status).toBe(200)

    await page.waitForFunction(() => navigator.serviceWorker.controller)
    await stopRelay()
    await hub.stop()
    try {
      await page.reload()
      await expect
        .poll(() => signedInAs(page), { timeout: 60_000 })
        .toBe(userId)
      // The hub's first page takes it there too.
      await page.goto(PUBLIC_APP_URL)
      await expect
        .poll(() => signedInAs(page), { timeout: 60_000 })
        .toBe(userId)
      expect(page.url()).toMatch(/\/pc\//)
    } finally {
      await hub.start()
      stopRelay = await startSignalingRelay(undefined, PUBLIC_APP_URL)
    }
  } finally {
    await context.close()
  }
})

test('a computer with another certificate is never connected to', async ({
  page: computer,
  browser,
}) => {
  const code = new URL(await codeOnComputer(computer))
  const said = new URLSearchParams(code.hash.slice(1))
  const key = said.get('key') as string
  said.set('key', (key.startsWith('A') ? 'B' : 'A') + key.slice(1))
  code.hash = said.toString()

  const { context, page } = await phone(browser)
  try {
    await page.goto(code.href)
    await expect(
      page.getByText(/Can’t connect to the church computer/),
    ).toBeVisible({ timeout: 60_000 })
    expect(await signedInAs(page)).toBeUndefined()
  } finally {
    await context.close()
  }
})

test('signed out, it stays signed out; signed in by password, it stays signed in', async ({
  page: computer,
  browser,
  request,
}) => {
  const { data: users } = await (await request.get('/api/users')).json()
  const { name } = (users as { id: number; name: string }[]).find(
    ({ id }) => id === userId,
  ) as { name: string }
  const code = await codeOnComputer(computer)
  // A laptop scans nothing: the code's address is opened on it.
  const context = await browser.newContext({
    locale: 'en-US',
    storageState: { cookies: [], origins: [] },
  })
  const page = await context.newPage()
  try {
    await page.goto(code)
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
    await page.getByRole('button', { name: 'Account' }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Sign out' })
      .click()
    await expect.poll(() => signedInAs(page)).toBeNull()
    await page.reload()
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBeNull()

    await page.getByRole('button', { name }).first().click()
    await page.locator('#login-password').fill(PASSWORD)
    await page.locator('#login-password').press('Enter')
    await expect.poll(() => signedInAs(page)).toBe(userId)
    await page.reload()
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
  } finally {
    await context.close()
  }
})
