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
import { impersonateComputer } from './helpers/relay-impostor'
import { setRemoteAccess } from './helpers/set-remote-access'
import { startSignalingRelay } from './helpers/signaling-relay'
import { pageApi } from './helpers/web-app'
import { PUBLIC_APP_URL, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * A phone connected by the code on Settings › Phones (CH-443): it opens the
 * hub's page, encrypted end to end to the computer whose certificate the
 * code names, and is signed in. The day the church has no internet it opens
 * the same way, over the church's own network, to pages it never opened
 * before too; it never connects to another computer in its place, nor to a
 * new one unasked.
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
  // Another spec may have turned it off, which the computer keeps to.
  await setRemoteAccess(request, true)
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

/** Opens a code on a browser that never connected there: one tap says yes. */
async function openCode(page: Page, code: string): Promise<void> {
  await page.goto(code)
  await page.getByRole('button', { name: 'Connect' }).click()
}

/** Every page's code is on the device, for a day with no internet. */
const pagesKept = (page: Page) =>
  page.waitForFunction(
    () => performance.getEntriesByName('church-hub:pages-kept').length > 0,
    undefined,
    { timeout: 90_000 },
  )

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
    await openCode(page, code)
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
    expect(page.url()).toMatch(/\/pc\/[a-z0-9]{12}\//)
    expect(page.url()).not.toContain('#t=')
    const pc = /\/pc\/[a-z0-9]{12}\//.exec(page.url())?.[0]
    // The menu says who is signed in, not that nobody is.
    await page.getByTestId('phone-menu-button').click()
    await expect(
      page.getByRole('button', { name: /^(Account|Cont)$/ }),
    ).toContainText('E2E Agents')
    await page.keyboard.press('Escape')
    // Its page is the hub's own: a terminal may open on it.
    const terminals = await pageApi(page, 'GET', '/api/mixing/terminals')
    expect(terminals.status).toBe(200)

    await pagesKept(page)
    await stopRelay()
    await hub.stop()
    try {
      await page.reload()
      await expect
        .poll(() => signedInAs(page), { timeout: 60_000 })
        .toBe(userId)
      // A song opens, though none was opened here with the internet on.
      const { json } = await pageApi(page, 'GET', '/api/songs?limit=1')
      const [song] = (json?.data as { songs: { id: number; title: string }[] })
        .songs
      await page.goto(`${new URL(page.url()).origin}${pc}songs/${song.id}`)
      await expect(page.getByText(song.title).first()).toBeVisible({
        timeout: 60_000,
      })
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
    await openCode(page, code.href)
    await expect(
      page.getByText(/Can’t connect to the church computer/),
    ).toBeVisible({ timeout: 60_000 })
    expect(await signedInAs(page)).toBeUndefined()
  } finally {
    await context.close()
  }
})

test('a relay that answers in the computer’s place, naming a certificate of its own beside the computer’s, gets nothing', async ({
  page: computer,
  browser,
}) => {
  // Away from the church, only the relay leads to the computer: nothing
  // answers at the address the code names (TEST-NET-1).
  const code = new URL(await codeOnComputer(computer))
  const said = new URLSearchParams(code.hash.slice(1))
  said.set('at', '192.0.2.1:9')
  code.hash = said.toString()

  const { context, page } = await phone(browser)
  const impostor = await impersonateComputer(
    context,
    SIGNALING_RELAY_URL,
    said.get('key') as string,
  )
  try {
    await openCode(page, code.href)
    const refused = page.getByText(/Can’t connect to the church computer/)
    await expect
      .poll(
        async () =>
          impostor.seen.received.length > 0 || (await refused.isVisible()),
        { timeout: 60_000 },
      )
      .toBe(true)
    expect(impostor.seen.answered).toBeGreaterThan(0)
    expect(impostor.seen.received).toEqual([])

    // The same code, once the relay is honest: the computer itself, with
    // nothing to ask, as this browser said yes to it.
    await impostor.stop()
    await page.goto('about:blank')
    await page.goto(code.href)
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
  } finally {
    await impostor.stop()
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
    await openCode(page, code)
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

test('signed out while the computer doesn’t answer, the page shows nobody signed in', async ({
  page: computer,
  browser,
  request,
}) => {
  const { data: users } = await (await request.get('/api/users')).json()
  const { name } = (users as { id: number; name: string }[]).find(
    ({ id }) => id === userId,
  ) as { name: string }
  const code = await codeOnComputer(computer)
  const context = await browser.newContext({
    locale: 'en-US',
    storageState: { cookies: [], origins: [] },
  })
  const page = await context.newPage()
  try {
    await openCode(page, code)
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
    // From the next load on the computer is found, and never answers.
    await page.addInitScript(() => {
      RTCPeerConnection.prototype.setRemoteDescription = () =>
        new Promise(() => {})
    })
    await page.reload()
    // Open all the same, as the person it knew last.
    await expect(page.getByTestId('church-pc-away')).toBeVisible({
      timeout: 60_000,
    })
    const account = page.getByRole('button', { name: 'Account' })
    await expect(account).toContainText(name)
    await account.click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Sign out' })
      .click()
    await expect(page.getByText(name)).toHaveCount(0)
    // Opened again, it asks the computer who it is, as nobody.
    await page.reload()
    await expect(page.locator('#loading-screen')).toBeVisible()
    await expect(page.getByText(name)).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('a link to a computer it never connected to asks first; “Not now” leaves the browser with its own church', async ({
  page: computer,
  browser,
}) => {
  const code = await codeOnComputer(computer)
  // As a stranger's link: another computer, by its certificate.
  const stranger = new URL(code)
  const said = new URLSearchParams(stranger.hash.slice(1))
  const key = said.get('key') as string
  said.set('key', (key.startsWith('A') ? 'B' : 'A') + key.slice(1))
  stranger.hash = said.toString()

  const { context, page } = await phone(browser)
  try {
    await openCode(page, code)
    await expect.poll(() => signedInAs(page), { timeout: 60_000 }).toBe(userId)
    const own = page.url()

    // Another page, as a link tapped elsewhere opens one.
    const tapped = await context.newPage()
    await tapped.goto(stranger.href)
    await expect(
      tapped.getByText('Connect to the church computer?'),
    ).toBeVisible()
    await tapped.getByRole('button', { name: 'Not now' }).click()
    await expect
      .poll(() => signedInAs(tapped), { timeout: 60_000 })
      .toBe(userId)
    expect(new URL(tapped.url()).pathname.split('/')[2]).toBe(
      new URL(own).pathname.split('/')[2],
    )

    // Another person's code of its own church asks too.
    const others = new URL(code)
    const theirs = new URLSearchParams(others.hash.slice(1))
    theirs.set('t', 'usr_someone-else')
    others.hash = theirs.toString()
    await tapped.goto('about:blank')
    await tapped.goto(others.href)
    await expect(
      tapped.getByText('Connect to the church computer?'),
    ).toBeVisible()

    // Its own code again: nothing to ask.
    await tapped.goto('about:blank')
    await tapped.goto(code)
    await expect
      .poll(() => signedInAs(tapped), { timeout: 60_000 })
      .toBe(userId)
  } finally {
    await context.close()
  }
})
