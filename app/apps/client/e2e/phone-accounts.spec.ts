import { expect, type Page, test } from '@playwright/test'

import { openPhoneApp } from './helpers/paired-phone'

/**
 * The phone app's accounts (CH-344). While it connects, the start-up card
 * offers Cancel (back to the start screen, every retry stopped) and Change
 * account (the chooser); the phone remembers every account it signed
 * into, until it signs out of it, and opens any of them again with one
 * tap, without signing in again. The `page` fixture plays the computer.
 */

/** A computer that never answers: `.invalid` never resolves. */
const STUCK = 'http://church-pc.invalid:3000'
const NOWHERE = { relay: 'http://relay.invalid', room: 'no-room' }

async function createUser(page: Page, name: string) {
  const created = await page.request.post('/api/users', {
    data: { name, permissions: ['songs.view', 'control_room.view'] },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  return { name, token: data.token as string }
}

/** Who the phone signs in as on `computer`, with the token it holds now. */
const signedInAs = (app: Page, computer: string) =>
  app
    .evaluate(async (origin) => {
      const token = localStorage.getItem('church-hub-user-auth') ?? ''
      const response = await fetch(`${origin}/api/auth/me`, {
        headers: { 'X-User-Auth': token },
      })
      return ((await response.json()) as { data: { name: string } | null }).data
        ?.name
    }, computer)
    .catch(() => null)

/** The phone's menu › Account › Change account: its start screen. */
async function changeAccountFromMenu(app: Page) {
  await app.getByTestId('phone-menu-button').click()
  await app.getByRole('button', { name: /^(Account|Cont)$/ }).click()
  await app.getByTestId('account-menu-change-account').click()
  await expect(app.getByTestId('phone-start')).toBeVisible()
}

const row = (app: Page, name: string) =>
  app.getByTestId('phone-account-row').filter({ hasText: name })

test('stuck connecting: Change account opens the chooser, and Cancel goes back to the start screen with no attempt left running', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const { phone, app } = await openPhoneApp(
    browser,
    { pairing: { token: 'usr_stuck', computer: STUCK, pairing: NOWHERE } },
    baseURL,
  )
  const attempts: string[] = []
  app.on('request', (request) => {
    if (request.url().includes('.invalid')) attempts.push(request.url())
  })
  const card = app.getByTestId('startup-card')

  await test.step('the connecting card has both ways out from its first moment', async () => {
    await expect(card.getByTestId('connecting-cancel')).toBeVisible()
    await expect(card.getByTestId('connecting-change-account')).toBeVisible()
    // One account: the card names it; the chooser waits for Change account.
    await expect(card.getByTestId('connecting-account')).toContainText(
      'church-pc.invalid:3000',
    )
    await expect(card.getByTestId('phone-accounts')).toHaveCount(0)
  })

  await test.step('Change account lists the account it connects to, and adds another', async () => {
    await card.getByTestId('connecting-change-account').click()
    const stuck = card.getByTestId('phone-account-row')
    await expect(stuck).toHaveCount(1)
    await expect(stuck).toContainText('church-pc.invalid:3000')
    await expect(stuck.getByRole('button').first()).toBeDisabled()
    await card.getByTestId('phone-account-add').click()
    await expect(app.locator('#api-url')).toBeVisible()
    // Back: the start screen keeps the account to open again.
    await app.getByTestId('phone-start-back').click()
    await expect(row(app, 'church-pc.invalid:3000')).toBeVisible()
  })

  await test.step('opened again, Cancel stops it for good', async () => {
    await row(app, 'church-pc.invalid:3000').getByRole('button').first().click()
    await expect(card.getByTestId('connecting-cancel')).toBeVisible()
    await expect.poll(() => attempts.length).toBeGreaterThan(0)
    await card.getByTestId('connecting-cancel').click()
    await expect(app.getByTestId('phone-start')).toBeVisible()
    await expect(row(app, 'church-pc.invalid:3000')).toBeVisible()
    // Longer than a retry's wait (10 s): no attempt, no reconnect loop.
    const tried = attempts.length
    await app.waitForTimeout(12_000)
    expect(attempts.slice(tried)).toEqual([])
  })
  await phone.close()
})

test('two accounts: the chooser lists both, one tap opens the other without signing in, and signing out of one keeps the other', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const computer = baseURL as string
  const stamp = Date.now()
  const anna = await createUser(page, `Anna ${stamp}`)
  const ben = await createUser(page, `Ben ${stamp}`)
  const { phone, app } = await openPhoneApp(
    browser,
    { pairing: { token: anna.token, computer, pairing: NOWHERE } },
    baseURL,
  )
  await expect.poll(() => signedInAs(app, computer)).toBe(anna.name)
  await expect(app.getByTestId('phone-menu-button')).toBeVisible()

  await test.step('another account added from the menu', async () => {
    await changeAccountFromMenu(app)
    await expect(app.getByTestId('phone-account-row')).toHaveCount(1)
    await expect(row(app, anna.name)).toBeVisible()
    await app.getByTestId('phone-account-add').click()
    await app
      .locator('#api-url')
      .fill(`${computer}/api/auth/user/${encodeURIComponent(ben.token)}`)
    await app
      .getByRole('button', { name: /^(Test connection|Testează conexiunea)$/ })
      .click()
    await app
      .getByRole('button', {
        name: /^(Save and continue|Salvează și continuă)$/,
      })
      .click()
    await expect.poll(() => signedInAs(app, computer)).toBe(ben.name)
    await expect(app.getByTestId('phone-menu-button')).toBeVisible()
  })

  await test.step('while it connects, the card shows the chooser at once', async () => {
    // The computer holds its answer: the phone stays on the card.
    await app.route(`${computer}/health`, () => {})
    await app.reload()
    const card = app.getByTestId('startup-card')
    await expect(card.getByTestId('phone-account-row')).toHaveCount(2)
    await expect(
      card.getByTestId('phone-account-row').filter({ hasText: ben.name }),
    ).toHaveAttribute('data-current', 'true')
    // Anna's, from the card: no sign-in, her kept token.
    await card
      .getByTestId('phone-account-row')
      .filter({ hasText: anna.name })
      .getByRole('button')
      .first()
      .click()
    await expect(
      card.getByTestId('phone-account-row').filter({ hasText: anna.name }),
    ).toHaveAttribute('data-current', 'true')
    // The computer answers again: the app opens on Anna's account.
    await app.unroute(`${computer}/health`)
    await expect.poll(() => signedInAs(app, computer)).toBe(anna.name)
    await expect(app.getByTestId('phone-start')).toHaveCount(0)
    await expect(app.getByTestId('phone-menu-button')).toBeVisible()
  })

  await test.step('signing out of one keeps the other', async () => {
    await changeAccountFromMenu(app)
    await expect(app.getByTestId('phone-account-row')).toHaveCount(2)
    // It asks first: Keep leaves it there.
    await row(app, ben.name).getByTestId('phone-account-sign-out').click()
    await app.getByTestId('phone-account-keep').click()
    await expect(row(app, ben.name)).toBeVisible()
    await row(app, ben.name).getByTestId('phone-account-sign-out').click()
    await app.getByTestId('phone-account-sign-out-confirm').click()
    await expect(app.getByTestId('phone-account-row')).toHaveCount(1)
    await row(app, anna.name).getByRole('button').first().click()
    await expect.poll(() => signedInAs(app, computer)).toBe(anna.name)
    await expect(app.getByTestId('phone-menu-button')).toBeVisible()
  })

  await test.step('signing out in the app forgets that account alone', async () => {
    await app.getByTestId('phone-menu-button').click()
    await app.getByRole('button', { name: /^(Account|Cont)$/ }).click()
    await app
      .getByRole('button', { name: /^(Sign out|Deconectează-te)$/ })
      .click()
    await expect(app.getByTestId('phone-start')).toBeVisible()
    await expect(app.getByTestId('phone-account-row')).toHaveCount(0)
    await expect(app.getByTestId('phone-start-connect')).toBeVisible()
  })
  await phone.close()
})
