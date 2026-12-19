import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  type FakeCloudState,
  fakeChurchHubCloud,
} from './helpers/fake-church-hub-cloud'

/**
 * T-284: the onboarding's Cloud step is the sign-in alone, "Continue with
 * Google" large on top; once signed in, a step of its own asks for the
 * church's name, city and country (a searchable country list), which names
 * it in the cloud.
 */

const NEXT = /^(Continue|Continuă)$/
const SIDEBAR_KEY = 'sidebar_configuration'

async function setSetting(
  request: APIRequestContext,
  key: string,
  value: string,
) {
  const res = await request.post('/api/settings/app_settings', {
    data: { key, value },
  })
  expect(res.ok()).toBeTruthy()
}

/** Opens the onboarding on its Cloud step. */
async function openCloudStep(page: Page) {
  await page.goto('/')
  const onboarding = page.getByTestId('onboarding')
  await onboarding.getByRole('button', { name: NEXT }).click()
  await onboarding.getByRole('button', { name: NEXT }).click()
  await expect(onboarding.getByTestId('onboarding-cloud')).toBeVisible()
  return onboarding
}

/** Signs in with Google, the browser's part done as if by the owner. */
async function signInWithGoogle(page: Page, cloud: FakeCloudState) {
  const onboarding = page.getByTestId('onboarding')
  const popup = page.waitForEvent('popup')
  await onboarding.getByTestId('onboarding-cloud-sign-in').click()
  await (await popup).close()
  cloud.sync = 'owned'
  cloud.backupOn = true
}

test.describe('onboarding: sign in, then name the church', () => {
  let sidebarConfig = ''
  let cloud: FakeCloudState

  test.beforeEach(async ({ page, request }) => {
    const res = await request.get(`/api/settings/app_settings/${SIDEBAR_KEY}`)
    sidebarConfig = (await res.json()).data?.value ?? ''
    await setSetting(request, 'onboarding_pending', 'true')
    cloud = await fakeChurchHubCloud(page)
    await page.route('**/api/sync/cloud/owner/providers', (route) =>
      route.fulfill({ json: { data: { providers: ['google', 'apple'] } } }),
    )
  })

  // Leave the shared test database as the other specs expect it.
  test.afterEach(async ({ request }) => {
    await setSetting(request, 'onboarding_pending', 'false')
    if (sidebarConfig) await setSetting(request, SIDEBAR_KEY, sidebarConfig)
  })

  test('a large Google button, then the church with a searchable country list', {
    tag: '@smoke',
  }, async ({ page }) => {
    const onboarding = await openCloudStep(page)

    await test.step('the Cloud step is the sign-in alone, Google large on top', async () => {
      const google = onboarding.getByTestId('onboarding-cloud-sign-in')
      const apple = onboarding.getByTestId('onboarding-cloud-sign-in-apple')
      await expect(google).toHaveText(
        /^(Continue with Google|Continuă cu Google)$/,
      )
      await expect(apple).toBeVisible()
      const big = await google.boundingBox()
      const small = await apple.boundingBox()
      expect(big?.height).toBeGreaterThanOrEqual(48)
      expect(big?.width).toBeGreaterThanOrEqual(300)
      // Google first, above Apple.
      expect(big?.y ?? 0).toBeLessThan(small?.y ?? 0)
      await expect(onboarding.getByTestId('church-profile-name')).toHaveCount(0)
      await expect(
        onboarding.getByTestId('onboarding-cloud-local-only'),
      ).toBeVisible()
    })

    await test.step('signed in: on to the church step', async () => {
      await signInWithGoogle(page, cloud)
      const church = onboarding.getByTestId('onboarding-church')
      await expect(church).toBeVisible()
      await expect(church).toContainText('owner@example.com')
      expect(cloud.signInBodies).toEqual([
        expect.objectContaining({ provider: 'google' }),
      ])
      // Saved with no name and city, it says what is missing and sends nothing.
      await onboarding.getByTestId('onboarding-church-save').click()
      await expect(
        church.getByTestId('onboarding-church-missing'),
      ).toBeVisible()
      expect(cloud.profileBodies).toEqual([])
    })

    const church = onboarding.getByTestId('onboarding-church')
    const country = church.getByTestId('church-profile-country')

    await test.step('Romania comes first and chosen; typing "rom" finds it', async () => {
      await expect(country).toContainText(/^(Romania|România)RO$/)
      await country.click()
      const list = page.getByTestId('church-profile-country-dropdown')
      await expect(
        list.getByTestId('church-profile-country-option').first(),
      ).toContainText(/(Romania|România)/)
      await page.getByTestId('church-profile-country-search').fill('rom')
      await expect(
        list.getByTestId('church-profile-country-option'),
      ).toHaveCount(1)
      await expect(list).toContainText(/(Romania|România)/)
      await page.keyboard.press('Escape')
      await expect(list).toHaveCount(0)
    })

    await test.step('the keyboard chooses a country: type to filter, Enter', async () => {
      await country.focus()
      await page.keyboard.type('mold')
      const list = page.getByTestId('church-profile-country-dropdown')
      await expect(list).toContainText(/(Moldova)/)
      await page.keyboard.press('Enter')
      await expect(list).toHaveCount(0)
      await expect(country).toContainText(/^(Moldova|Republica Moldova)MD$/)
      await expect(country).toBeFocused()
    })

    await test.step('saving names the church in the cloud', async () => {
      await church.getByTestId('church-profile-name').fill('Biserica Emanuel')
      await church.getByTestId('church-profile-city').fill('Chișinău')
      await expect(church.getByTestId('onboarding-church-missing')).toHaveCount(
        0,
      )
      await onboarding.getByTestId('onboarding-church-save').click()
      await expect(
        onboarding.getByTestId('onboarding-church-page'),
      ).toContainText('https://web.example.com/')
      expect(cloud.profileBodies).toEqual([
        { name: 'Biserica Emanuel', city: 'Chișinău', country: 'MD' },
      ])
    })
  })

  test('a church named before comes filled in; unchanged, it saves nothing', async ({
    page,
  }) => {
    cloud.profile = {
      name: 'Biserica Harul',
      city: 'Oradea',
      country: 'RO',
      slug: 'harul-oradea',
      pageUrl: 'https://web.example.com/harul-oradea',
    }
    const onboarding = await openCloudStep(page)
    await signInWithGoogle(page, cloud)

    const church = onboarding.getByTestId('onboarding-church')
    await expect(church.getByTestId('church-profile-name')).toHaveValue(
      'Biserica Harul',
    )
    await expect(church.getByTestId('church-profile-city')).toHaveValue(
      'Oradea',
    )
    await onboarding.getByTestId('onboarding-church-save').click()
    await expect(
      onboarding.getByTestId('onboarding-church-page'),
    ).toContainText('/harul-oradea')
    expect(cloud.profileBodies).toEqual([])

    // Back from Ready returns to the church, then to the signed-in Cloud step.
    await onboarding.getByRole('button', { name: /^(Back|Înapoi)$/ }).click()
    await expect(church).toBeVisible()
    await onboarding.getByRole('button', { name: /^(Back|Înapoi)$/ }).click()
    await expect(
      onboarding.getByTestId('onboarding-cloud-connected'),
    ).toBeVisible()
    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(church).toBeVisible()
  })
})
