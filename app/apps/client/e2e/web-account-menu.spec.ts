import { expect, type Locator, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * The web app's Google sign-in lives in the account menu at the bottom of
 * the sidebar, above "Leave this church": signed in, it signs out; signed
 * out, it signs in. The church switcher at the top keeps only "Add a
 * church", lined up with the churches. A guest (no church) gets "Sign in
 * with Google" under its user row, without opening a menu, until signed
 * in. Every item fits on one line, in English and Romanian, on a desktop
 * and on a phone. Against the self-hosted backend, Google and the bucket
 * stood in for.
 */

const ACCOUNT = { sub: 'google-menu-user', email: 'account.menu@example.com' }
const CHURCH = { name: `E2E Menu ${Date.now()}`, city: 'Oradea' }

const TEXTS = {
  en: {
    account: 'Account',
    signIn: 'Sign in with Google',
    add: 'Add a church',
    leave: 'Leave this church',
  },
  ro: {
    account: 'Cont',
    signIn: 'Conectează-te cu Google',
    add: 'Adaugă o biserică',
    leave: 'Ieși din biserică',
  },
}
type Texts = (typeof TEXTS)['en']

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function foundChurch() {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${mintOwnerTicket(ACCOUNT)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...CHURCH, country: 'RO', userName: 'E2E Elder' }),
  })
  expect(response.status).toBe(201)
}

type Lang = keyof typeof TEXTS

async function openChurch(page: Page, lang: Lang) {
  google.account = ACCOUNT
  await page.goto(`${publicApp.url}/login`)
  await page.getByTestId('web-sign-in').click()
  await page
    .getByTestId('web-sign-in-church')
    .filter({ hasText: CHURCH.name })
    .click()
  await waitForApp(page)
  await showIn(page, lang)
}

/** A browser with no church: the web app as a guest. */
async function openAsGuest(page: Page, lang: Lang) {
  google.account = ACCOUNT
  await page.goto(publicApp.url)
  await waitForApp(page)
  await showIn(page, lang)
}

/** Google stood in for answered, and /login lists the account's church. */
async function expectSignedInOnLogin(page: Page) {
  await expect(
    page.getByTestId('web-sign-in-church').filter({ hasText: CHURCH.name }),
  ).toBeVisible({ timeout: 30_000 })
}

async function showIn(page: Page, lang: Lang) {
  // The app's saved language, then the app shown in it.
  const saved = await pageApi(page, 'POST', '/api/settings/app_settings', {
    key: 'language',
    value: lang,
  })
  expect(saved.status).toBe(200)
  await page.reload()
  await waitForApp(page)
}

/** On a phone the sidebar is a drawer, opened from the tab bar's More. */
async function showSidebar(page: Page) {
  const more = page.getByTestId('mobile-tab-more')
  const switcher = page.getByTestId('church-switcher')
  const shown = await switcher.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.right > 0 && box.left < window.innerWidth
  })
  if (shown || !(await more.isVisible())) return
  await more.click()
  await expect(switcher).toBeInViewport()
}

async function openAccountMenu(page: Page, texts: Texts): Promise<Locator> {
  await showSidebar(page)
  await page.getByRole('button', { name: texts.account, exact: true }).click()
  return page.getByRole('menu')
}

async function openChurchSwitcher(page: Page): Promise<Locator> {
  await showSidebar(page)
  await page.getByTestId('church-switcher').click()
  return page.getByTestId('church-switcher-panel')
}

/** The item's label is one line tall, and (`whole`) shows all of its text. */
async function expectOneLine(item: Locator, whole = true) {
  const label = item.locator('span.truncate')
  await expect(label).toBeVisible()
  const box = await label.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(el).lineHeight),
    clipped: el.scrollWidth > el.clientWidth,
  }))
  expect(box.height).toBeLessThanOrEqual(box.lineHeight + 1)
  if (whole) expect(box.clipped).toBe(false)
}

/** `upper` sits above `lower`. */
async function expectAbove(upper: Locator, lower: Locator) {
  const [a, b] = [await upper.boundingBox(), await lower.boundingBox()]
  expect(a && b && a.y + a.height <= b.y).toBe(true)
}

async function checkMenus(page: Page, texts: Texts) {
  // Signed in: the switcher only adds a church, lined up with the churches.
  const switcher = await openChurchSwitcher(page)
  const add = page.getByTestId('church-switcher-add')
  await expect(add).toHaveText(texts.add)
  await expectOneLine(add)
  const church = page.getByTestId('church-switcher-item').first()
  const label = add.locator('span.truncate')
  const name = church.locator('span.truncate').first()
  const [labelBox, nameBox] = [
    await label.boundingBox(),
    await name.boundingBox(),
  ]
  expect(Math.abs((labelBox?.x ?? 0) - (nameBox?.x ?? -9))).toBeLessThan(1)
  await expect(switcher.getByText(texts.signIn)).toHaveCount(0)
  await expect(switcher.getByText(ACCOUNT.email)).toHaveCount(0)
  await page.keyboard.press('Escape')

  // The account menu signs out of Google, above Leave.
  let menu = await openAccountMenu(page, texts)
  const signOut = menu.getByTestId('account-menu-sign-out')
  const leave = menu.getByTestId('account-menu-leave-church')
  await expect(signOut).toContainText(ACCOUNT.email)
  await expect(leave).toHaveText(texts.leave)
  await expectOneLine(signOut, false)
  await expectOneLine(leave)
  await expectAbove(signOut, leave)
  await expect(menu.getByText(texts.signIn)).toHaveCount(0)
  // A church's user is no guest: no sign-in button under the user row.
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)

  // Signed out: it signs in, in the same place.
  await signOut.click()
  const signIn = menu.getByTestId('account-menu-sign-in')
  await expect(signIn).toHaveText(texts.signIn)
  await expectOneLine(signIn)
  await expectAbove(signIn, leave)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)

  // ...and never in the church switcher.
  const signedOutSwitcher = await openChurchSwitcher(page)
  await expect(page.getByTestId('church-switcher-add')).toBeVisible()
  await expect(signedOutSwitcher.getByText(texts.signIn)).toHaveCount(0)
  await page.keyboard.press('Escape')

  // Reopened, the account menu still offers the sign-in: straight to Google.
  menu = await openAccountMenu(page, texts)
  await menu.getByTestId('account-menu-sign-in').click()
  await expectSignedInOnLogin(page)
}

async function checkGuest(page: Page, texts: Texts) {
  // Under the guest's user row, as tall and as wide as it, on one line.
  await showSidebar(page)
  const row = page.getByRole('button', { name: texts.account, exact: true })
  const button = page.getByTestId('guest-sign-in')
  await expect(button).toHaveText(texts.signIn)
  await expectOneLine(button)
  await expectAbove(row, button)
  const [rowBox, buttonBox] = [
    await row.boundingBox(),
    await button.boundingBox(),
  ]
  expect(
    Math.abs((rowBox?.height ?? 0) - (buttonBox?.height ?? -9)),
  ).toBeLessThan(1)
  expect(Math.abs((rowBox?.x ?? 0) - (buttonBox?.x ?? -9))).toBeLessThan(1)
  expect(
    Math.abs((rowBox?.width ?? 0) - (buttonBox?.width ?? -9)),
  ).toBeLessThan(1)

  // It starts the Google sign-in; signed in, the guest has none.
  await button.click()
  await expectSignedInOnLogin(page)
  await page.goto(publicApp.url)
  await waitForApp(page)
  await showSidebar(page)
  await expect(row).toBeVisible()
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)
}

test.describe
  .serial('The web app’s account menu signs in and out of Google', () => {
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
      await foundChurch()
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    const cases = [
      {
        name: 'on a desktop, in English',
        lang: 'en',
        width: 1280,
        height: 860,
      },
      {
        name: 'on a desktop, in Romanian',
        lang: 'ro',
        width: 1280,
        height: 860,
      },
      { name: 'on a phone, in Romanian', lang: 'ro', width: 390, height: 844 },
    ] as const
    for (const { name, lang, width, height } of cases) {
      test(name, async ({ browser }) => {
        const context = await browser.newContext({
          viewport: { width, height },
          hasTouch: width < 768,
        })
        const page = await context.newPage()
        await openChurch(page, lang)
        await checkMenus(page, TEXTS[lang])
        await context.close()
      })

      test(`a guest signs in from under its user row, ${name}`, async ({
        browser,
      }) => {
        const context = await browser.newContext({
          viewport: { width, height },
          hasTouch: width < 768,
        })
        const page = await context.newPage()
        await openAsGuest(page, lang)
        await checkGuest(page, TEXTS[lang])
        await context.close()
      })
    }
  })
