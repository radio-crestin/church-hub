import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { APPLE_SERVICES_ID, FakeApple } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { FakeTelnyx } from './helpers/fake-telnyx'
import { connectedTo, meshProbe } from './helpers/mesh-probe'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import {
  findSong,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'
import {
  appBaseOf,
  churchMenuName,
  openChurchMenu,
  openFromChurchMenu,
  showWebAppIn,
} from './helpers/web-sign-in'
import type { LiveTarget } from '../../server/src/service/live-sync/liveUrl'

/**
 * Accounts on the web app, against the self-hosted backend offering
 * Apple, Google and email codes (Apple, Google, Telnyx and the bucket
 * stood in for). Signing in happens in the church menu at the sidebar's
 * foot: back from the provider an account's only church opens by itself,
 * several are listed to switch between, each at its own address
 * (`/<slug>/…`), the live session and the WebRTC mesh following the church
 * open. The sign-in is kept by the backend's session, out of the page's
 * reach, until signing out; the church PC's sign-in leaves a browser signed
 * out. A link to a church's page asks a visitor to sign in for it, and
 * tells another church's user they have no access. Someone in no church
 * starts one; join links that aren't one are refused. Deleting the account
 * takes the same account's confirmation. Links to songs name them by uuid,
 * the same on every device.
 */

const RUN = Date.now()
const SLOW = { timeout: 150_000 }
const EMAIL_FOUNDER = {
  sub: `email:code.web.${RUN}@example.com`,
  email: `code.web.${RUN}@example.com`,
}
const APPLE_FOUNDER = {
  sub: `000123.e2e.founder.${RUN}`,
  email: `apple.founder.${RUN}@example.com`,
}
const MEMBER = { sub: 'google-wa-member', email: 'wa.member@example.com' }
const OTHER = { sub: 'google-wa-other', email: 'wa.other@example.com' }
const FOUNDER = { sub: 'google-wa-founder', email: 'wa.founder@example.com' }
const LINKER = { sub: 'google-wa-linker', email: 'wa.linker@example.com' }
const EMAIL_CHURCH = `E2E Email Church ${RUN}`
const APPLE_CHURCH = `E2E Apple Church ${RUN}`
const GRACE = `E2E Grace ${RUN}`
const HOPE = `E2E Hope ${RUN}`
const OTHERS = `E2E Others ${RUN}`
const LINKS = `E2E Links Church ${RUN}`
const NEW_CHURCH = { name: `E2E New Church ${RUN}`, city: 'Arad' }
const NO_ACCESS = /You don’t have access to|Nu ai acces la/

const s3 = new FakeS3()
const apple = new FakeApple()
const google = new FakeGoogle()
const telnyx = new FakeTelnyx()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** Each founded church's address and id, by its name. */
const churches = new Map<string, { slug: string; churchId: string }>()

/** A church `account` founds on the hub (named, so it has an address). */
async function found(account: { sub: string; email: string }, name: string) {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${mintOwnerTicket(account)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      city: 'Oradea',
      country: 'RO',
      userName: 'E2E Elder',
    }),
  })
  expect(response.status).toBe(201)
  churches.set(name, (await response.json()) as never)
}

const slugOf = (name: string) => churches.get(name)?.slug ?? '-'
const pathOf = (page: Page) => new URL(page.url()).pathname

async function newPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    locale: 'en-US',
  })
  return { context, page: await context.newPage() }
}

/**
 * Signs in with Google from the church menu of a guest's app (the backend
 * offers several providers, so `?signin` would show the choice); the
 * caller waits for where it lands.
 */
async function signInWithGoogle(page: Page, account: typeof MEMBER) {
  google.account = account
  await page.goto(publicApp.url)
  await waitForApp(page)
  const panel = await openChurchMenu(page)
  await panel.getByTestId('church-menu-sign-in').click()
}

/** Signs in with Google and waits for the account's only church, `church`. */
async function signInToOnlyChurch(
  page: Page,
  account: typeof MEMBER,
  church: string,
) {
  await signInWithGoogle(page, account)
  await expect(churchMenuName(page)).toHaveText(church, SLOW)
  await waitForApp(page)
}

/** Signs in with Apple from the church menu; its only church opens, in English. */
async function signInWithApple(
  page: Page,
  account: typeof APPLE_FOUNDER,
  church: string,
) {
  apple.account = account
  await page.goto(publicApp.url)
  await waitForApp(page)
  const panel = await openChurchMenu(page)
  await panel.getByTestId('church-menu-sign-in-apple').click()
  await expect(churchMenuName(page)).toHaveText(church, SLOW)
  await waitForApp(page)
  await showWebAppIn(page, 'en')
}

/** The address holds no sign-in answer, and is the app's, not /login. */
function expectCleanAddress(page: Page) {
  const url = new URL(page.url())
  expect(url.pathname).not.toMatch(/\/login$/)
  expect(`${url.search}${url.hash}`).not.toMatch(/nonce|ticket|signin/)
}

/** Another device of `account`'s user in the church named `name`. */
async function deviceOf(
  account: typeof MEMBER,
  name: string,
): Promise<LiveTarget> {
  const churchId = churches.get(name)?.churchId ?? ''
  const response = await fetch(
    `${service.url}/sync/member/churches/${churchId}/devices`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${mintOwnerTicket(account)}` },
    },
  )
  expect(response.status).toBe(201)
  const { token } = (await response.json()) as { token: string }
  return { serviceUrl: service.url, churchId, token }
}

/** The church's live state on the backend, as text. */
async function liveStateOf({ churchId, token }: LiveTarget): Promise<string> {
  const response = await fetch(`${service.url}/live/churches/${churchId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return response.ok ? JSON.stringify(await response.json()) : ''
}

/** The church's live devices, as its founder's ticket lists its churches. */
async function deviceCount(account: typeof MEMBER, name: string) {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    headers: { Authorization: `Bearer ${mintOwnerTicket(account)}` },
  })
  const listed = (await response.json()) as {
    churches: { slug: string; deviceCount: number }[]
  }
  return (
    listed.churches.find((church) => church.slug === slugOf(name))
      ?.deviceCount ?? 0
  )
}

/** Settings › Church Hub Cloud of the church open here. */
async function openCloudSettings(page: Page) {
  await page.goto(`${publicApp.url}${appBaseOf(page)}/settings/cloud`)
  await waitForApp(page)
  const section = page.getByTestId('delete-account-section')
  await expect(section).toBeVisible({ timeout: 60_000 })
  return section
}

/** Sends this browser's changes to the church, until none are left. */
async function sendChanges(page: Page) {
  await expect
    .poll(
      async () => {
        await pageApi(page, 'POST', '/api/sync/now')
        const status = await pageApi(page, 'GET', '/api/sync/status')
        return (status.json?.data as { pendingCount: number } | undefined)
          ?.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

test.describe
  .serial('Accounts on the web app', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await apple.start()
      await google.start()
      await telnyx.start()
      await service.start(s3.endpoint, {
        ...apple.serviceEnv,
        ...google.serviceEnv,
        ...telnyx.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      await found(EMAIL_FOUNDER, EMAIL_CHURCH)
      await found(
        { sub: `apple:${APPLE_FOUNDER.sub}`, email: APPLE_FOUNDER.email },
        APPLE_CHURCH,
      )
      await found(MEMBER, GRACE)
      await found(MEMBER, HOPE)
      await found(OTHER, OTHERS)
      await found(LINKER, LINKS)
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await telnyx.stop()
      await google.stop()
      await apple.stop()
      await s3.stop()
    })

    test('a code sent by email signs in from the church menu, its only church opens; the sign-in is kept, out of the page’s reach, until signing out', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      await page.goto(publicApp.url)
      await waitForApp(page)
      await showWebAppIn(page, 'en')
      const panel = await openChurchMenu(page)
      await expect(panel.getByTestId('church-menu-sign-in-email')).toHaveText(
        'Sign in with email',
      )
      await panel.getByTestId('church-menu-sign-in-email').click()
      await page.waitForURL(/\/sync\/auth\/email\?flow=/)
      await page.getByLabel('Email').fill(EMAIL_FOUNDER.email)
      await page.getByRole('button', { name: 'Email me a code' }).click()
      await expect(page.getByTestId('email-code-form')).toBeVisible()
      await page.getByLabel('Code').fill(telnyx.codeFor(EMAIL_FOUNDER.email))
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(churchMenuName(page)).toHaveText(EMAIL_CHURCH, SLOW)
      await waitForApp(page)
      expectCleanAddress(page)

      // The next visit: still signed in, by the backend's session alone.
      await page.reload()
      await waitForApp(page)
      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-email')).toHaveText(
        EMAIL_FOUNDER.email,
      )
      // Nothing of the sign-in is readable by the page's scripts.
      const stored = await page.evaluate(() =>
        JSON.stringify({
          ...localStorage,
          ...sessionStorage,
          cookie: document.cookie,
        }),
      )
      expect(stored).not.toMatch(/ch[oaw]_/)

      await menu.getByTestId('church-menu-sign-out').click()
      await expect(menu.getByTestId('church-menu-sign-in-email')).toBeVisible()
      const refreshed = await page.request.post(
        `${service.url}/sync/member/session/refresh`,
        { headers: { Origin: publicApp.url } },
      )
      expect(refreshed.status()).toBe(401)
      await context.close()
    })

    test('an Apple account signs in from the church menu and its only church opens; the church PC’s sign-in made in a browser leaves it signed out', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      await signInWithApple(page, APPLE_FOUNDER, APPLE_CHURCH)
      expectCleanAddress(page)
      expect(pathOf(page)).toContain(`/${slugOf(APPLE_CHURCH)}/`)
      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-email')).toHaveText(
        APPLE_FOUNDER.email,
      )
      await context.close()

      // As the PC opens it: its own receiver on localhost gets the answer.
      const pc = await newPage(browser)
      google.account = { sub: 'google-pc-owner', email: APPLE_FOUNDER.email }
      let next = `${service.url}/sync/owner/sign-in?${new URLSearchParams({
        returnUrl: 'http://127.0.0.1:9/api/sync/cloud/owner/callback',
        nonce: `e2e-pc-sign-in-${RUN}`,
      })}`
      while (!next.startsWith('http://127.0.0.1:9/')) {
        const response = await pc.context.request.get(next, {
          maxRedirects: 0,
        })
        next = new URL(response.headers().location ?? '', next).toString()
      }
      expect(new URL(next).searchParams.get('ticket')).toMatch(/^cho_/)
      const refreshed = await pc.context.request.post(
        `${service.url}/sync/member/session/refresh`,
        { headers: { Origin: publicApp.url } },
      )
      expect(refreshed.status()).toBe(401)
      await pc.page.goto(publicApp.url)
      await waitForApp(pc.page)
      const offered = await openChurchMenu(pc.page)
      await expect(offered.getByTestId('church-menu-sign-in')).toBeVisible()
      await expect(offered.getByTestId('church-menu-email')).toHaveCount(0)
      await pc.context.close()
    })

    test('two churches: the menu lists both, each opens at its own address and switching follows it with the live session and mesh; signing out keeps them here', async ({
      browser,
    }) => {
      const targets = {
        grace: await deviceOf(MEMBER, GRACE),
        hope: await deviceOf(MEMBER, HOPE),
      }
      const probes = {
        grace: meshProbe(targets.grace),
        hope: meshProbe(targets.hope),
      }
      const { context, page } = await newPage(browser)
      try {
        // Back from Google with no church open here: the menu is open on them.
        await signInWithGoogle(page, MEMBER)
        const panel = page.getByTestId('church-menu-panel')
        await expect(panel.getByTestId('church-menu-email')).toHaveText(
          MEMBER.email,
          SLOW,
        )
        await expect(panel.getByTestId('church-menu-church')).toHaveCount(2)
        expectCleanAddress(page)
        await openFromChurchMenu(page, GRACE)
        expect(pathOf(page).startsWith(`/${slugOf(GRACE)}/`)).toBe(true)
        // Grace open: the browser is in Grace's mesh, not Hope's.
        await connectedTo(probes.grace, 1)
        expect(probes.hope.connected()).toHaveLength(0)

        // An address of before moves under the church's.
        await page.goto(`${publicApp.url}/songs`)
        await waitForApp(page)
        expect(pathOf(page)).toBe(`/${slugOf(GRACE)}/songs`)

        // Switching from the songs list opens Hope's, and its mesh.
        await openFromChurchMenu(page, HOPE)
        expect(pathOf(page)).toBe(`/${slugOf(HOPE)}/songs`)
        await expect
          .poll(() => probes.grace.connected().length, { timeout: 60_000 })
          .toBe(0)
        await connectedTo(probes.hope, 1)

        // Hope's live session: a slide presented now is Hope's, never Grace's.
        const title = `E2E Hope Live ${RUN}`
        const song = await pageApi(page, 'POST', '/api/songs', {
          title,
          slides: [{ content: '<p>Hope verse</p>', sortOrder: 0 }],
        })
        expect(song.status, JSON.stringify(song.json)).toBe(201)
        const shown = await pageApi(
          page,
          'POST',
          '/api/presentation/temporary-song',
          { songId: (song.json?.data as { id: number }).id, slideIndex: 0 },
        )
        expect(shown.status).toBe(200)
        await expect
          .poll(() => liveStateOf(targets.hope), { timeout: 30_000 })
          .toContain(title)
        expect(await liveStateOf(targets.grace)).not.toContain(title)

        // Back to Grace: its kept device, no new one.
        const devicesBefore = await deviceCount(MEMBER, GRACE)
        await openFromChurchMenu(page, GRACE)
        expect(pathOf(page)).toBe(`/${slugOf(GRACE)}/songs`)
        expect(await deviceCount(MEMBER, GRACE)).toBe(devicesBefore)

        // Signed out: the sign-in is back in the same place, the churches stay.
        const menu = await openChurchMenu(page)
        await menu.getByTestId('church-menu-sign-out').click()
        await expect(menu.getByTestId('church-menu-sign-in')).toBeVisible()
        await expect(menu.getByTestId('church-menu-current')).toContainText(
          GRACE,
        )
        await expect(menu.getByTestId('church-menu-church')).toHaveCount(1)
        await page.keyboard.press('Escape')

        // A kept church's address that is no church's (as if a sync service a
        // join link named had given it) never goes into the address bar.
        await page.evaluate(
          ({ churchId }) => {
            const key = 'church-hub-church-bindings'
            const kept = JSON.parse(localStorage.getItem(key) ?? '[]') as {
              churchId: string
            }[]
            localStorage.setItem(
              key,
              JSON.stringify(
                kept.map((binding) =>
                  binding.churchId === churchId
                    ? {
                        ...binding,
                        slug: '/evil.example',
                        verifiedAt: Date.now(),
                      }
                    : binding,
                ),
              ),
            )
            localStorage.setItem('church-hub-active-church', churchId)
          },
          { churchId: churches.get(GRACE)?.churchId ?? '' },
        )
        await page.goto(`${publicApp.url}/present`)
        await waitForApp(page)
        const url = new URL(page.url())
        expect(url.origin).toBe(new URL(publicApp.url).origin)
        expect(url.pathname).toBe('/present')
      } finally {
        await probes.grace.stop()
        await probes.hope.stop()
        await context.close()
      }
    })

    test('a link to a church’s page: a visitor signs in for it and lands on it; another church’s user gets “no access” and nothing of it; an app route never passes for a church', async ({
      browser,
    }) => {
      // Signed out: the app asks to sign in for Grace, then lands on the page.
      const visitor = await newPage(browser)
      google.account = MEMBER
      const shared = `/${slugOf(GRACE)}/settings/screens`
      await visitor.page.goto(`${publicApp.url}${shared}`)
      const panel = visitor.page.getByTestId('church-menu-panel')
      await expect(panel).toBeVisible(SLOW)
      await expect(
        panel.getByTestId('church-menu-sign-in-block'),
      ).toContainText(GRACE)
      await panel.getByTestId('church-menu-sign-in').click()
      await expect(churchMenuName(visitor.page)).toHaveText(GRACE, SLOW)
      await waitForApp(visitor.page)
      expect(pathOf(visitor.page)).toBe(shared)
      expect(new URL(visitor.page.url()).hash).toBe('')
      await visitor.context.close()

      // Holding Others' session, Hope's address: no access, no app, no data.
      const { context, page } = await newPage(browser)
      await signInToOnlyChurch(page, OTHER, OTHERS)
      const devices: number[] = []
      page.on('response', (response) => {
        if (/\/sync\/member\/churches\/[^/]+\/devices/.test(response.url())) {
          devices.push(response.status())
        }
      })
      await page.goto(`${publicApp.url}/${slugOf(HOPE)}/songs`)
      const notice = page.getByTestId('no-access')
      await expect(notice).toBeVisible(SLOW)
      await expect(notice).toContainText(NO_ACCESS)
      await expect(notice).toContainText(HOPE)
      await expect(page.getByTestId('no-access-email')).toHaveText(OTHER.email)
      await expect(page.getByTestId('church-menu')).toHaveCount(0)
      expect(devices).toEqual([])
      expect(pathOf(page)).toBe(`/${slugOf(HOPE)}/songs`)

      // The backend gives Hope's devices to Hope's users only.
      const refused = await fetch(
        `${service.url}/sync/member/churches/${churches.get(HOPE)?.churchId}/devices`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mintOwnerTicket(OTHER)}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: 'E2E browser' }),
        },
      )
      expect(refused.status).toBe(403)

      // Back on its own church's address, its own church opens.
      await page.goto(`${publicApp.url}/${slugOf(OTHERS)}/songs`)
      await expect(churchMenuName(page)).toHaveText(OTHERS, SLOW)

      // The backend refuses an app route as a church's address.
      const response = await fetch(
        `${service.url}/sync/public/churches/song-key`,
      )
      expect(response.status).toBe(404)
      await page.goto(`${publicApp.url}/song-key`)
      await expect(page.getByTestId('church-sign-in')).toHaveCount(0)
      await context.close()
    })

    test('someone in no church starts one, which runs here like the app and syncs to the cloud; a join link that isn’t one, or that no church gave, is refused', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = FOUNDER
      // Signed out, joining or starting a church offers the sign-in first.
      await page.goto(`${publicApp.url}/present?signin=add`)
      const dialog = page.getByTestId('join-or-start')
      await expect(dialog).toBeVisible(SLOW)
      await dialog.getByTestId('join-sign-in-button').click()
      await expect(dialog.getByTestId('join-instructions')).toContainText(
        FOUNDER.email,
        SLOW,
      )
      await waitForApp(page)
      await showWebAppIn(page, 'en')
      const openJoin = async () => {
        const menu = await openChurchMenu(page)
        await menu.getByTestId('church-menu-join').click()
        await expect(dialog).toBeVisible()
      }
      await openJoin()
      await dialog.getByTestId('join-church-link').fill('https://example.com/x')
      await dialog.getByTestId('join-church-link-open').click()
      await expect(
        dialog.getByText(
          'That isn’t a Church Hub join link. Check the link and try again.',
        ),
      ).toBeVisible()

      await dialog.getByTestId('no-church-tab-found').click()
      await dialog.getByTestId('church-profile-name').fill(NEW_CHURCH.name)
      await dialog.getByTestId('church-profile-city').fill(NEW_CHURCH.city)
      await dialog.getByTestId('found-church-user').fill('E2E Founder')
      await dialog.getByTestId('found-church-submit').click()
      await expect(churchMenuName(page)).toHaveText(NEW_CHURCH.name, SLOW)
      await waitForApp(page)
      // An app page, never `/`: the landing page on the hub.
      expect(pathOf(page)).not.toBe('/')

      // Its administrator, with every permission.
      const me = await pageApi(page, 'GET', '/api/auth/me')
      const user = (
        me.json as { data: { name: string; permissions: string[] } }
      ).data
      expect(user.name).toBe('E2E Founder')
      expect(user.permissions).toEqual(
        expect.arrayContaining(['songs.create', 'users.edit', 'programs.edit']),
      )
      // Owned by the founder's account, and listed as theirs on the web.
      const listed = await fetch(`${service.url}/sync/member/churches`, {
        headers: { Authorization: `Bearer ${mintOwnerTicket(FOUNDER)}` },
      })
      expect(
        ((await listed.json()) as { churches: unknown[] }).churches,
      ).toEqual([expect.objectContaining({ name: NEW_CHURCH.name })])
      // A song made here goes up to the church.
      const created = await pageApi(page, 'POST', '/api/songs', {
        title: `E2E Web Hymn ${RUN}`,
        slides: [{ content: '<p>Web hymn words</p>', sortOrder: 0 }],
      })
      expect(created.status).toBe(201)
      await sendChanges(page)

      // A well-formed link this service never gave: it opens this app's own
      // join page, its fragment as it came, and the join flow refuses it.
      await openJoin()
      const fragment = `c=${'A'.repeat(16)}-${'b'.repeat(43)}&t=e2e-token&s=${encodeURIComponent(service.url)}`
      const opened = page.waitForEvent(
        'framenavigated',
        (frame) => frame === page.mainFrame() && frame.url().includes('/join#'),
      )
      await dialog
        .getByTestId('join-church-link')
        .fill(`https://elsewhere.example/join#${fragment}`)
      await dialog.getByTestId('join-church-link-open').click()
      expect((await opened).url()).toBe(`${publicApp.url}/join#${fragment}`)
      await expect(
        page.getByText(
          /This link no longer works|Could not reach Church Hub|Linkul nu mai este valabil|Church Hub Cloud nu răspunde/,
        ),
      ).toBeVisible({ timeout: 60_000 })
      await context.close()
    })

    test('deleting the account takes the same account: another one confirming deletes nothing and is signed out; the owner deletes it, Apple’s grant revoked, its church forgotten here', async ({
      browser,
    }) => {
      const owner = {
        sub: `000123.e2e.deleted.${RUN}`,
        email: `deleted.${RUN}@example.com`,
      }
      const church = `E2E Deleted Church ${RUN}`
      await found({ sub: `apple:${owner.sub}`, email: owner.email }, church)
      const { context, page } = await newPage(browser)
      await signInWithApple(page, owner, church)
      await expect(await openCloudSettings(page)).toContainText(owner.email)

      // Another Apple account confirms: nothing deleted, nobody signed in.
      apple.account = {
        sub: `000123.e2e.wrong.${RUN}`,
        email: `wrong.${RUN}@example.com`,
      }
      await page.getByTestId('delete-account').click()
      await page
        .getByTestId('delete-account-confirm')
        .getByRole('button', { name: 'Delete account' })
        .click()
      await expect(page.getByTestId('delete-account-failed')).toHaveText(
        `You signed in with a different account. Nothing was deleted. Sign in with ${owner.email} and try again.`,
        SLOW,
      )
      await expect(churchMenuName(page)).toHaveText(church)
      let menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-email')).toHaveCount(0)

      // The owner signs in again and deletes it.
      apple.account = owner
      await menu.getByTestId('church-menu-sign-in-apple').click()
      await expect(churchMenuName(page)).toHaveText(church, SLOW)
      await waitForApp(page)
      await openCloudSettings(page)
      await page.getByTestId('delete-account').click()
      const dialog = page.getByTestId('delete-account-confirm')
      await expect(dialog).toContainText('Delete your account?')
      await expect(dialog).toContainText('You own 1 church')
      const revokedBefore = apple.revoked.length
      await dialog.getByRole('button', { name: 'Delete account' }).click()

      // Apple signs the same account in again; back in the app, signed out.
      menu = page.getByTestId('church-menu-panel')
      await expect(menu).toBeVisible(SLOW)
      // (A guest's app, in Romanian.)
      await expect(menu.getByTestId('church-menu-notice')).toHaveText(
        /^(Your account has been deleted\. Your churches still have all their data\.|Contul tău a fost șters\. Datele bisericilor tale s-au păstrat\.)$/,
      )
      await expect(menu.getByTestId('church-menu-email')).toHaveCount(0)
      await expect(churchMenuName(page)).not.toHaveText(church)
      expect(new URL(page.url()).hash).toBe('')
      expect(apple.revoked.slice(revokedBefore)).toEqual([
        {
          token: expect.stringMatching(/^apple-refresh-/),
          hint: 'refresh_token',
          clientId: APPLE_SERVICES_ID,
        },
      ])

      // Signing the same Apple account in again finds no church.
      await menu.getByTestId('church-menu-sign-in-apple').click()
      const again = page.getByTestId('church-menu-panel')
      await expect(again.getByTestId('church-menu-email')).toHaveText(
        owner.email,
        SLOW,
      )
      await expect(again.getByTestId('church-menu-church')).toHaveCount(0)
      await context.close()
    })

    test('a song’s link names it by uuid: copied on one browser it opens the same song on another, where its number is another song', async ({
      browser,
    }) => {
      const opened: BrowserContext[] = []
      const signedIn = async () => {
        const { context, page } = await newPage(browser)
        opened.push(context)
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await signInToOnlyChurch(page, LINKER, LINKS)
        await waitForLibrary(page)
        await showWebAppIn(page, 'en')
        return page
      }
      try {
        const [a, b] = [await signedIn(), await signedIn()]
        // B numbers a song of its own first, so A's ids name other rows on B.
        const onB = await pageApi(b, 'POST', '/api/songs', {
          title: `B only ${RUN}`,
          slides: [],
        })
        expect(onB.status, JSON.stringify(onB.json)).toBe(201)
        const song = `E2E Linked Song ${RUN}`
        const made = await pageApi(a, 'POST', '/api/songs', {
          title: song,
          slides: [{ content: '<p>Har și pace vouă</p>', sortOrder: 0 }],
        })
        expect(made.status, JSON.stringify(made.json)).toBe(201)
        const songOnA = (made.json?.data as { id: number }).id
        await sendChanges(a)
        await sendChanges(b)

        // On A, the old numeric address opens it; the address and the copied
        // link name it by uuid.
        await a.goto(`${publicApp.url}/${slugOf(LINKS)}/songs/${songOnA}`)
        await expect(a.getByText('Har și pace vouă').first()).toBeVisible({
          timeout: 60_000,
        })
        await expect(a).toHaveURL(
          new RegExp(`/${slugOf(LINKS)}/songs/[0-9a-f-]{32,36}$`),
        )
        await selectAction(a, 'song-actions-menu', 'copy-app-link')
        const link = await a.evaluate(() => navigator.clipboard.readText())
        expect(new URL(link).pathname).toBe(pathOf(a))

        // On B, the same song, under another id.
        await expect
          .poll(
            async () => {
              await pageApi(b, 'POST', '/api/sync/now')
              return findSong(b, song)
            },
            { timeout: 90_000, intervals: [1000, 2000] },
          )
          .toBeTruthy()
        expect(await findSong(b, song)).not.toBe(songOnA)
        await b.goto(link)
        await waitForApp(b)
        await expect(b.getByText('Har și pace vouă').first()).toBeVisible({
          timeout: 60_000,
        })
        expect(pathOf(b)).toBe(new URL(link).pathname)
        // A's numeric address is another song here: why links carry the uuid.
        await b.goto(`${publicApp.url}/${slugOf(LINKS)}/songs/${songOnA}`)
        await expect(b.getByText(`B only ${RUN}`).first()).toBeVisible({
          timeout: 60_000,
        })
      } finally {
        for (const context of opened) await context.close()
      }
    })
  })
