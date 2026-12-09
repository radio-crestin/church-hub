import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import {
  churchMenuName,
  openChurchMenu,
  openFromChurchMenu,
  showWebAppIn as showIn,
  signInOnWeb,
} from './helpers/web-sign-in'

/**
 * Signing in and choosing a church happen inside the web app, in the
 * church menu at the sidebar's foot (bottom left; on a phone, a bottom
 * sheet from More): there is no sign-in page. A guest's menu invites to
 * sign in; back from Google, an account's only church opens by itself,
 * several are listed to switch between, and an account in no church is
 * offered to join or start one. Old /login links land in the app. Against
 * the self-hosted backend, Google and the bucket stood in for.
 */

const RUN = Date.now()
const ONE = {
  account: { sub: 'google-cm-one', email: 'cm.one@example.com' },
  churches: [{ name: `E2E Only ${RUN}`, city: 'Oradea' }],
}
const TWO = {
  account: { sub: 'google-cm-two', email: 'cm.two@example.com' },
  churches: [
    { name: `E2E First ${RUN}`, city: 'Arad' },
    { name: `E2E Second ${RUN}`, city: 'Cluj' },
  ],
}
const NOBODY = {
  account: { sub: 'google-cm-nobody', email: 'cm.nobody@example.com' },
  churches: [],
}
type Member = typeof ONE

const TEXTS = {
  en: {
    choose: 'Choose your church',
    signIn: 'Sign in with Google',
    join: 'Join or start a church',
    leave: 'Leave this church',
    signOut: 'Sign out',
    noChurch: 'You’re not in a church yet.',
  },
  ro: {
    choose: 'Alege-ți biserica',
    signIn: 'Conectează-te cu Google',
    join: 'Alătură-te sau adaugă o nouă biserică',
    leave: 'Ieși din biserică',
    signOut: 'Deconectează-te',
    noChurch: 'Încă nu ești la nicio biserică.',
  },
}

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** Each founded church's page address. */
const slugs = new Map<string, string>()

async function foundChurches({ account, churches }: Member) {
  for (const church of churches) {
    const response = await fetch(`${service.url}/sync/member/churches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mintOwnerTicket(account)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...church, country: 'RO', userName: 'E2E Elder' }),
    })
    expect(response.status).toBe(201)
    slugs.set(church.name, ((await response.json()) as { slug: string }).slug)
  }
}

async function newPage(browser: Browser, phone = false) {
  const context = await browser.newContext({
    viewport: phone
      ? { width: 390, height: 844 }
      : { width: 1280, height: 860 },
    hasTouch: phone,
    locale: 'en-US',
  })
  return { context, page: await context.newPage() }
}

/** The address holds no sign-in answer, and is the app's, not /login. */
function expectCleanAddress(page: Page) {
  const url = new URL(page.url())
  expect(url.pathname).not.toMatch(/\/login$/)
  expect(`${url.search}${url.hash}`).not.toMatch(/nonce|ticket|signin/)
}

/** The item's label fits on one line, whole (not cut short with an ellipsis). */
async function expectOneLine(item: Locator) {
  const box = await item.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(el).lineHeight),
    overflow: el.scrollWidth - el.clientWidth,
  }))
  expect(box.height).toBeLessThanOrEqual(box.lineHeight + 1)
  expect(box.overflow).toBeLessThanOrEqual(0)
}

test.describe
  .serial('The web app’s church menu: signing in and choosing a church', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      await foundChurches(ONE)
      await foundChurches(TWO)
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a guest signs in from the bottom left, and its only church opens', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = ONE.account
      await page.goto(publicApp.url)
      await waitForApp(page)
      await showIn(page, 'en')

      // The sidebar's foot invites: no sign-in page, no top switcher.
      const trigger = page.getByTestId('church-menu')
      await expect(churchMenuName(page)).toHaveText(TEXTS.en.choose)
      await expect(trigger).toContainText(TEXTS.en.signIn)
      const [sidebar, box] = [
        await page.getByTestId('main-sidebar').boundingBox(),
        await trigger.boundingBox(),
      ]
      expect(box && sidebar && box.x - sidebar.x).toBeLessThan(16)
      expect(box && sidebar && sidebar.y + sidebar.height - box.y).toBeLessThan(
        120,
      )

      const panel = await openChurchMenu(page)
      await expect(panel.getByTestId('church-menu-church')).toHaveCount(0)
      await panel.getByTestId('church-menu-sign-in').click()

      // Back from Google: the account's only church, at its address.
      await expect(churchMenuName(page)).toHaveText(ONE.churches[0].name, {
        timeout: 150_000,
      })
      await waitForApp(page)
      expectCleanAddress(page)
      expect(new URL(page.url()).pathname).toContain(
        `/${slugs.get(ONE.churches[0].name)}/`,
      )
      await context.close()
    })

    test('two churches: signed in, the menu lists both; one tap switches; signing out keeps them here', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = TWO.account
      const [first, second] = TWO.churches
      await signInOnWeb(page, publicApp.url)
      expectCleanAddress(page)

      // Back from Google with no church open here: the menu is open on them.
      const panel = page.getByTestId('church-menu-panel')
      await expect(panel).toBeVisible()
      await expect(panel.getByTestId('church-menu-email')).toHaveText(
        TWO.account.email,
      )
      await expect(panel.getByTestId('church-menu-church')).toHaveCount(2)
      await openFromChurchMenu(page, first.name)
      await showIn(page, 'en')

      // The menu: this church once, the other to switch to, join, the
      // account once and Sign out. No leaving here (it is in Settings).
      let menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-current')).toContainText(
        first.name,
      )
      await expect(menu.getByTestId('church-menu-church')).toHaveText([
        new RegExp(second.name),
      ])
      await expect(menu.getByTestId('church-menu-search')).toHaveCount(0)
      await expect(menu.getByTestId('church-menu-join')).toHaveText(
        TEXTS.en.join,
      )
      await expect(menu.getByTestId('church-menu-email')).toHaveText(
        TWO.account.email,
      )
      await expect(menu.getByTestId('church-menu-sign-out')).toHaveText(
        TEXTS.en.signOut,
      )
      await expect(menu.getByText(TEXTS.en.leave)).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()

      // Switching from the songs list opens the other church's songs list.
      await page.getByTestId('sidebar-link-songs').click()
      await expect(page).toHaveURL(/\/songs(\?|$)/)
      await openFromChurchMenu(page, second.name)
      expect(new URL(page.url()).pathname).toBe(
        `/${slugs.get(second.name)}/songs`,
      )

      // Signed out: the sign-in is back in the same place, the churches stay.
      menu = await openChurchMenu(page)
      await menu.getByTestId('church-menu-sign-out').click()
      await expect(menu.getByTestId('church-menu-sign-in')).toBeVisible()
      await expect(menu.getByTestId('church-menu-current')).toContainText(
        second.name,
      )
      await expect(menu.getByTestId('church-menu-church')).toHaveCount(1)
      await expect(churchMenuName(page)).toHaveText(second.name)

      // In Romanian, on the desktop popover: every label whole, on one line.
      await showIn(page, 'ro')
      menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-join')).toHaveText(
        TEXTS.ro.join,
      )
      await expectOneLine(
        menu.getByTestId('church-menu-join').locator('span.truncate'),
      )
      await context.close()
    })

    test('on a phone, in Romanian: the menu is a bottom sheet with 44px rows', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser, true)
      google.account = TWO.account
      await signInOnWeb(page, publicApp.url)
      await openFromChurchMenu(page, TWO.churches[0].name)
      await showIn(page, 'ro')

      const sheet = await openChurchMenu(page)
      const box = await sheet.boundingBox()
      expect(box && Math.round(box.y + box.height)).toBe(844)
      expect(box?.width).toBe(390)
      const rows = sheet.getByTestId('church-menu-church')
      await expect(rows).toHaveCount(1)
      for (const row of [
        rows.first(),
        sheet.getByTestId('church-menu-join'),
        sheet.getByTestId('church-menu-sign-out'),
      ]) {
        expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      }
      await expect(sheet.getByTestId('church-menu-join')).toHaveText(
        TEXTS.ro.join,
      )
      await expectOneLine(
        sheet.getByTestId('church-menu-join').locator('span.truncate'),
      )
      await expect(sheet.getByTestId('church-menu-sign-out')).toHaveText(
        TEXTS.ro.signOut,
      )

      // It switches from there too.
      await rows.filter({ hasText: TWO.churches[1].name }).click()
      await expect(churchMenuName(page)).toHaveText(TWO.churches[1].name, {
        timeout: 150_000,
      })
      await context.close()
    })

    test('an account in no church is offered to join or start one, in the app', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = NOBODY.account
      await signInOnWeb(page, publicApp.url)
      await expect(page.getByTestId('church-menu-panel')).toBeVisible()
      await showIn(page, 'en')

      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-empty')).toHaveText(
        TEXTS.en.noChurch,
      )
      await menu.getByTestId('church-menu-join').click()
      const dialog = page.getByTestId('join-or-start')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByTestId('join-instructions')).toContainText(
        NOBODY.account.email,
      )
      await dialog.getByTestId('no-church-tab-found').click()
      await expect(dialog.getByTestId('found-church')).toBeVisible()
      await dialog.getByTestId('join-or-start-close').click()
      await expect(dialog).toBeHidden()
      await expect(churchMenuName(page)).toHaveText('No church yet')
      await context.close()
    })

    test('a join link pasted in the dialog joins through the join flow', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      // Signed out: Google first, then back on joining or starting a church.
      google.account = NOBODY.account
      await page.goto(`${publicApp.url}/present?signin=add`)
      const dialog = page.getByTestId('join-or-start')
      await expect(dialog).toBeVisible({ timeout: 150_000 })
      await dialog.getByTestId('join-church-link').fill('not a link')
      await dialog.getByTestId('join-church-link-open').click()
      await expect(dialog).toContainText(
        /That isn’t a Church Hub join link|Acesta nu e un link de alăturare/,
      )

      // A well-formed link this service never issued: the join flow refuses it.
      const link = `https://hub.example/join#c=${'A'.repeat(16)}-${'b'.repeat(43)}&t=e2e-token&s=${encodeURIComponent(service.url)}`
      await dialog.getByTestId('join-church-link').fill(link)
      await dialog.getByTestId('join-church-link-open').click()
      // (The join flow takes the link off the address once it has answered.)
      await expect(
        page.getByText(
          /This link no longer works|Could not reach Church Hub|Linkul nu mai este valabil|Church Hub Cloud nu răspunde/,
        ),
      ).toBeVisible({ timeout: 60_000 })
      await context.close()
    })

    test('old addresses land in the app: /login, /login?add=1, /login?church=<slug>', async ({
      browser,
    }) => {
      const { context, page } = await newPage(browser)
      google.account = TWO.account

      // /login, signed out: Google, then the app with its church menu.
      await page.goto(`${publicApp.url}/login`)
      await expect(page.getByTestId('church-menu-panel')).toBeVisible({
        timeout: 150_000,
      })
      expectCleanAddress(page)
      await expect(page.getByTestId('church-menu-church')).toHaveCount(2)

      // /login?add=1, signed in: the app, on joining or starting a church.
      await page.goto(`${publicApp.url}/login?add=1`)
      await expect(page.getByTestId('join-or-start')).toBeVisible({
        timeout: 150_000,
      })
      expectCleanAddress(page)

      // /login?church=<slug> (an old church page's sign-in): that church opens.
      const second = TWO.churches[1].name
      await page.goto(`${publicApp.url}/login?church=${slugs.get(second)}`)
      await expect(churchMenuName(page)).toHaveText(second, {
        timeout: 150_000,
      })
      await waitForApp(page)
      expectCleanAddress(page)
      await context.close()
    })
  })
