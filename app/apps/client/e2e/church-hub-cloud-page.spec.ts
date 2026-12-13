import { expect, type Page, test } from '@playwright/test'

import {
  CLOUD_OWNER_EMAIL,
  FAKE_GOOGLE_URL,
  fakeChurchHubCloud,
} from './helpers/fake-church-hub-cloud'

/**
 * Church Hub Cloud is its own settings page, out of Settings › Backup: a
 * selector at the top says where the church's data lives (only on this
 * computer, or in Church Hub Cloud), with the benefits and what the cloud
 * never keeps. Choosing the cloud starts the one Google sign-in; choosing
 * this computer asks first, then signs out. Church Hub Cloud is stood in
 * for on the page; church-hub-cloud.spec.ts runs it against the backend.
 */

const PAGE_NAME = /^Church Hub Cloud$/
const SIGN_OUT = /^(Sign out|Deconectează-te)$/
const TURN_OFF_SYNC = /^(Turn off cloud sync|Oprește sincronizarea în cloud)$/

async function openCloudPage(page: Page) {
  await page.goto('/settings/cloud')
  const cloudPage = page.getByTestId('church-hub-cloud')
  await expect(cloudPage).toBeVisible()
  return cloudPage
}

/** Clicks the confirm button of the "keep it on this computer" question. */
async function confirmLocal(page: Page, name: RegExp) {
  const confirm = page.getByTestId('cloud-local-confirm')
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name }).click()
}

test.describe('Settings › Church Hub Cloud', () => {
  test('is a page of its own in the settings menu, found by the search', async ({
    page,
  }) => {
    await fakeChurchHubCloud(page)
    await page.goto('/settings/appearance')
    await page.getByRole('link', { name: PAGE_NAME }).click()
    await expect(page).toHaveURL(/\/settings\/cloud$/)
    await expect(page.getByTestId('data-location')).toBeVisible()

    await page.goto('/settings/appearance')
    const search = page.getByTestId('settings-search')
    await search.fill('church hub cloud')
    await search.press('Enter')
    await expect(page).toHaveURL(/\/settings\/cloud$/)
  })

  test('on this computer by default: the benefits and what the cloud never keeps', async ({
    page,
  }) => {
    await fakeChurchHubCloud(page)
    const cloudPage = await openCloudPage(page)
    const picker = cloudPage.getByTestId('data-location')
    await expect(picker).toHaveAttribute('data-setup', 'local')
    await expect(cloudPage.getByTestId('data-location-local')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(cloudPage.getByTestId('data-location-cloud')).toHaveAttribute(
      'aria-checked',
      'false',
    )

    const benefits = cloudPage.getByTestId('cloud-benefits')
    await expect(benefits.getByRole('listitem')).toHaveCount(4)
    await expect(benefits).toContainText('2 GB')
    await expect(benefits).toContainText(/30 (days|de zile)/)
    await expect(cloudPage.getByTestId('not-saved-in-cloud')).toContainText(
      /OBS.*YouTube.*Google Drive/,
    )

    // Signed out, nothing of an account: recovering or a guest church.
    await expect(cloudPage.getByTestId('cloud-account')).toHaveCount(0)
    await expect(cloudPage.getByTestId('cloud-backup-panel')).toHaveCount(0)
    await expect(cloudPage.getByTestId('cloud-recover')).toBeVisible()
    await expect(cloudPage.getByTestId('cloud-continue-guest')).toBeVisible()
  })

  test('choosing Church Hub Cloud signs in, then shows the account', async ({
    page,
  }) => {
    const cloud = await fakeChurchHubCloud(page)
    const cloudPage = await openCloudPage(page)
    const choice = cloudPage.getByTestId('data-location-cloud')

    const popup = page.waitForEvent('popup')
    await choice.click()
    expect((await popup).url()).toBe(FAKE_GOOGLE_URL)
    expect(cloud.signInBodies).toEqual([
      { intent: 'connect', provider: 'google' },
    ])
    // While the browser sign-in is open, the choice is in progress.
    await expect(choice).toHaveAttribute('aria-busy', 'true')
    await expect(cloudPage.getByRole('status')).toBeVisible()

    cloud.sync = 'owned'
    cloud.backupOn = true
    await expect(choice).toHaveAttribute('aria-checked', 'true')
    await expect(choice).toContainText(CLOUD_OWNER_EMAIL)
    await expect(cloudPage.getByTestId('cloud-account-email')).toHaveText(
      CLOUD_OWNER_EMAIL,
    )
    await expect(cloudPage.getByTestId('cloud-owner-email')).toContainText(
      CLOUD_OWNER_EMAIL,
    )
    await expect(cloudPage.getByTestId('cloud-backup-now')).toBeVisible()
  })

  test('with the backend down, choosing Church Hub Cloud says so in place', async ({
    page,
  }) => {
    const cloud = await fakeChurchHubCloud(page)
    await page.route('**/api/backend/check?*', (route) =>
      route.fulfill({ json: { data: { answers: false } } }),
    )
    const cloudPage = await openCloudPage(page)
    const choice = cloudPage.getByTestId('data-location-cloud')
    await choice.click()
    await expect(cloudPage.getByTestId('service-unreachable')).toBeVisible()
    expect(cloud.signInBodies).toEqual([])
    await expect(choice).toHaveAttribute('aria-checked', 'false')
    await expect(choice).toBeEnabled()
  })

  test('choosing this computer asks first, then signs out', async ({
    page,
  }) => {
    const cloud = await fakeChurchHubCloud(page)
    cloud.sync = 'owned'
    cloud.backupOn = true
    const cloudPage = await openCloudPage(page)
    const picker = cloudPage.getByTestId('data-location')
    await expect(picker).toHaveAttribute('data-setup', 'complete')

    // Cancelling keeps everything as it was.
    await cloudPage.getByTestId('data-location-local').click()
    const confirm = page.getByTestId('cloud-local-confirm')
    await expect(confirm).toContainText(/(stay in the cloud|rămân în cloud)/)
    await confirm.getByRole('button', { name: /^(Cancel|Anulează)$/ }).click()
    expect(cloud.signOuts).toBe(0)
    await expect(picker).toHaveAttribute('data-setup', 'complete')

    await cloudPage.getByTestId('data-location-local').click()
    await confirmLocal(page, SIGN_OUT)
    await expect(picker).toHaveAttribute('data-setup', 'local')
    await expect(cloudPage.getByTestId('cloud-account')).toHaveCount(0)
    expect(cloud.signOuts).toBe(1)
    // An owned church is signed out of, not turned off: it stays the owner's.
    expect(cloud.disconnects).toBe(0)
  })

  test('a guest church: shown as such, and this computer turns its sync off', async ({
    page,
  }) => {
    const cloud = await fakeChurchHubCloud(page)
    cloud.sync = 'guest'
    const cloudPage = await openCloudPage(page)
    const picker = cloudPage.getByTestId('data-location')
    await expect(picker).toHaveAttribute('data-setup', 'guest')
    await expect(cloudPage.getByTestId('data-location-cloud')).toContainText(
      /(Church without an owner|Biserică fără proprietar)/,
    )
    await expect(cloudPage.getByTestId('cloud-claim')).toBeVisible()

    await cloudPage.getByTestId('data-location-local').click()
    await expect(page.getByTestId('cloud-local-confirm')).toContainText(
      /(no owner|nu are proprietar)/,
    )
    await confirmLocal(page, TURN_OFF_SYNC)
    await expect(picker).toHaveAttribute('data-setup', 'local')
    expect(cloud.disconnects).toBe(1)
  })

  test('half set up: each says what is missing and offers to finish it', async ({
    page,
  }) => {
    const cloud = await fakeChurchHubCloud(page)
    cloud.sync = 'owned'
    const cloudPage = await openCloudPage(page)
    const picker = cloudPage.getByTestId('data-location')
    const choice = cloudPage.getByTestId('data-location-cloud')
    await expect(picker).toHaveAttribute('data-setup', 'syncOnly')
    await expect(choice).toContainText(
      /(cloud backups off|copii de rezervă în cloud oprite)/,
    )
    await expect(cloudPage.getByTestId('cloud-backup-sign-in')).toBeVisible()

    cloud.sync = 'off'
    cloud.backupOn = true
    await page.reload()
    await expect(picker).toHaveAttribute('data-setup', 'backupOnly')
    await expect(choice).toContainText(/(sync off|sincronizare oprită)/)
    await expect(cloudPage.getByTestId('cloud-sync-turn-on')).toBeVisible()
  })

  test('Settings › Backup keeps Drive and this computer, and links to Church Hub Cloud', async ({
    page,
  }) => {
    await fakeChurchHubCloud(page)
    await page.goto('/settings/backup')
    await expect(page.getByTestId('google-drive-section')).toBeVisible()
    await expect(page.getByTestId('local-backup-panel')).toBeVisible()
    await expect(page.getByTestId('church-hub-cloud')).toHaveCount(0)
    await expect(page.getByTestId('data-location')).toHaveCount(0)

    await page.getByTestId('backup-cloud-link').click()
    await expect(page).toHaveURL(/\/settings\/cloud$/)
    await expect(page.getByTestId('data-location')).toBeVisible()
  })
})
