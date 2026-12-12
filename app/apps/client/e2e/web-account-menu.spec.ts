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
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * The web app's sidebar menus. The Google sign-in lives in the account
 * menu at the bottom, above "Leave this church": signed in, it signs out;
 * signed out, it goes to Google. With another church to go to, the top is
 * a church switcher whose one action is "Add a church", lined up with the
 * churches; with none, the top is the church's name alone, and "Add a
 * church" is in the account menu. A guest (no church) gets "Sign in with
 * Google" under its user row until signed in. Every item fits on one
 * line, in English and Romanian, on a desktop and on a phone. Against the
 * self-hosted backend, Google and the bucket stood in for.
 */

const RUN = Date.now()
const ONE = {
  account: { sub: 'google-menu-one', email: 'one.church@example.com' },
  churches: [{ name: `E2E Only ${RUN}`, city: 'Oradea' }],
}
const TWO = {
  account: { sub: 'google-menu-two', email: 'two.churches@example.com' },
  churches: [
    { name: `E2E First ${RUN}`, city: 'Arad' },
    { name: `E2E Second ${RUN}`, city: 'Cluj' },
  ],
}
type Member = typeof ONE

const TEXTS = {
  en: {
    account: 'Account',
    signIn: 'Sign in with Google',
    add: 'Add a church',
    leave: 'Remove from this device',
  },
  ro: {
    account: 'Cont',
    signIn: 'Conectează-te cu Google',
    add: 'Adaugă o biserică',
    leave: 'Scoate de pe acest dispozitiv',
  },
}
type Lang = keyof typeof TEXTS
type Texts = (typeof TEXTS)['en']

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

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
  }
}

/** Signs in on /login as `member` and opens its first church. */
async function openChurch(page: Page, member: Member, lang: Lang) {
  google.account = member.account
  await page.goto(`${publicApp.url}/login`)
  await page.getByTestId('web-sign-in').click()
  await page
    .getByTestId('web-sign-in-church')
    .filter({ hasText: member.churches[0].name })
    .click()
  await waitForApp(page)
  await showIn(page, lang)
}

/** A browser with no church: the web app as a guest. */
async function openAsGuest(page: Page, lang: Lang) {
  google.account = ONE.account
  await page.goto(publicApp.url)
  await waitForApp(page)
  await showIn(page, lang)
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

/** Google stood in for answered, and /login lists the account's church. */
async function expectSignedInOnLogin(page: Page, member: Member) {
  await expect(
    page
      .getByTestId('web-sign-in-church')
      .filter({ hasText: member.churches[0].name }),
  ).toBeVisible({ timeout: 30_000 })
}

/** On a phone the sidebar is a drawer, opened from the tab bar's More. */
async function showSidebar(page: Page) {
  const more = page.getByTestId('mobile-tab-more')
  const top = page.getByTestId('church-switcher-name')
  const shown = await top.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.right > 0 && box.left < window.innerWidth
  })
  if (shown || !(await more.isVisible())) return
  await more.click()
  await expect(top).toBeInViewport()
  // Settled: the drawer has stopped sliding in.
  await expect
    .poll(async () => {
      const before = (await top.boundingBox())?.x
      await page.waitForTimeout(100)
      return before === (await top.boundingBox())?.x
    })
    .toBe(true)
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

/** `a` and `b` start at the same x. */
async function expectSameX(a: Locator, b: Locator) {
  const [boxA, boxB] = [await a.boundingBox(), await b.boundingBox()]
  expect(Math.abs((boxA?.x ?? 0) - (boxB?.x ?? -9))).toBeLessThan(1)
}

async function checkTwoChurches(page: Page, lang: Lang) {
  const texts = TEXTS[lang]
  const [first, second] = TWO.churches

  // The switcher lists both and adds a church, lined up with them.
  const switcher = await openChurchSwitcher(page)
  await expect(page.getByTestId('church-switcher-item')).toHaveCount(2)
  const add = page.getByTestId('church-switcher-add')
  await expect(add).toHaveText(texts.add)
  await expectOneLine(add)
  await expectSameX(
    add.locator('span.truncate'),
    page
      .getByTestId('church-switcher-item')
      .first()
      .locator('span.truncate')
      .first(),
  )
  await expect(switcher.getByText(texts.signIn)).toHaveCount(0)
  await expect(switcher.getByText(TWO.account.email)).toHaveCount(0)

  // It switches: the second church opens.
  await page
    .getByTestId('church-switcher-item')
    .filter({ hasText: second.name })
    .click()
  await waitForApp(page)
  // Each church keeps its own language.
  await showIn(page, lang)
  await showSidebar(page)
  await expect(page.getByTestId('church-switcher-name')).toHaveText(second.name)

  // The account menu signs out of Google, above Leave; adding is in the switcher.
  let menu = await openAccountMenu(page, texts)
  const signOut = menu.getByTestId('account-menu-sign-out')
  const leave = menu.getByTestId('account-menu-leave-church')
  await expect(signOut).toContainText(TWO.account.email)
  await expect(leave).toHaveText(texts.leave)
  await expectOneLine(signOut, false)
  await expectOneLine(leave)
  await expectAbove(signOut, leave)
  await expect(menu.getByText(texts.signIn)).toHaveCount(0)
  await expect(menu.getByTestId('account-menu-add-church')).toHaveCount(0)
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)

  // Signed out: it signs in, in the same place.
  await signOut.click()
  const signIn = menu.getByTestId('account-menu-sign-in')
  await expect(signIn).toHaveText(texts.signIn)
  await expectOneLine(signIn)
  await expectAbove(signIn, leave)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)

  // Both churches kept here: still a switcher, still with no sign-in.
  const signedOutSwitcher = await openChurchSwitcher(page)
  await expect(page.getByTestId('church-switcher-item')).toHaveCount(2)
  await expect(
    page.getByTestId('church-switcher-item').filter({ hasText: first.name }),
  ).toBeVisible()
  await expect(signedOutSwitcher.getByText(texts.signIn)).toHaveCount(0)
  await page.keyboard.press('Escape')

  // The account menu's sign-in goes straight to Google.
  menu = await openAccountMenu(page, texts)
  await menu.getByTestId('account-menu-sign-in').click()
  await expectSignedInOnLogin(page, TWO)
}

async function checkOneChurch(page: Page, texts: Texts) {
  // No switcher: the church's name alone, no chevron, nothing to open.
  await showSidebar(page)
  const header = page.getByTestId('church-header')
  await expect(header).toBeVisible()
  await expect(page.getByTestId('church-switcher-name')).toHaveText(
    ONE.churches[0].name,
  )
  await expect(header.locator('svg')).toHaveCount(0)
  await expect(page.getByTestId('church-switcher')).toHaveCount(0)
  await header.click()
  await expect(page.getByTestId('church-switcher-panel')).toHaveCount(0)

  // Adding a church is in the account menu: sign-out, add, leave.
  const menu = await openAccountMenu(page, texts)
  const signOut = menu.getByTestId('account-menu-sign-out')
  const add = menu.getByTestId('account-menu-add-church')
  const leave = menu.getByTestId('account-menu-leave-church')
  await expect(signOut).toContainText(ONE.account.email)
  await expect(add).toHaveText(texts.add)
  await expect(leave).toHaveText(texts.leave)
  await expectOneLine(add)
  await expectAbove(signOut, add)
  await expectAbove(add, leave)
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)
  await add.click()
  await expect(page).toHaveURL(/\/login\?add=1$/)
}

async function checkGuest(page: Page, texts: Texts) {
  // No church: no switcher, and a sign-in under the user row, as tall and
  // as wide as it, on one line.
  await showSidebar(page)
  await expect(page.getByTestId('church-header')).toBeVisible()
  const row = page.getByRole('button', { name: texts.account, exact: true })
  const button = page.getByTestId('guest-sign-in')
  await expect(button).toHaveText(texts.signIn)
  await expectOneLine(button)
  await expectAbove(row, button)
  const [rowBox, buttonBox] = [
    await row.boundingBox(),
    await button.boundingBox(),
  ]
  for (const side of ['x', 'width', 'height'] as const) {
    expect(
      Math.abs((rowBox?.[side] ?? 0) - (buttonBox?.[side] ?? -9)),
    ).toBeLessThan(1)
  }

  // Its account menu adds a church too.
  const menu = await openAccountMenu(page, texts)
  await expect(menu.getByTestId('account-menu-add-church')).toHaveText(
    texts.add,
  )
  await page.keyboard.press('Escape')

  // It starts the Google sign-in; signed in, the guest has none, and its
  // account's church is one to switch to.
  await button.click()
  await expectSignedInOnLogin(page, ONE)
  await page.goto(publicApp.url)
  await waitForApp(page)
  await showSidebar(page)
  await expect(page.getByTestId('church-switcher')).toBeVisible()
  await expect(row).toBeVisible()
  await expect(page.getByTestId('guest-sign-in')).toHaveCount(0)
}

test.describe
  .serial('The web app’s sidebar menus: switching church, signing in and out', () => {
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

    const cases = [
      {
        where: 'on a desktop, in English',
        lang: 'en',
        width: 1280,
        height: 860,
      },
      {
        where: 'on a desktop, in Romanian',
        lang: 'ro',
        width: 1280,
        height: 860,
      },
      { where: 'on a phone, in Romanian', lang: 'ro', width: 390, height: 844 },
    ] as const
    for (const { where, lang, width, height } of cases) {
      const newPage = async (browser: Browser) => {
        const context = await browser.newContext({
          viewport: { width, height },
          hasTouch: width < 768,
        })
        return { context, page: await context.newPage() }
      }

      test(`two churches: a switcher; Google in the account menu, ${where}`, async ({
        browser,
      }) => {
        const { context, page } = await newPage(browser)
        await openChurch(page, TWO, lang)
        await checkTwoChurches(page, lang)
        await context.close()
      })

      test(`one church: its name alone; adding in the account menu, ${where}`, async ({
        browser,
      }) => {
        const { context, page } = await newPage(browser)
        await openChurch(page, ONE, lang)
        await checkOneChurch(page, TEXTS[lang])
        await context.close()
      })

      test(`a guest signs in from under its user row, ${where}`, async ({
        browser,
      }) => {
        const { context, page } = await newPage(browser)
        await openAsGuest(page, lang)
        await checkGuest(page, TEXTS[lang])
        await context.close()
      })
    }
  })
