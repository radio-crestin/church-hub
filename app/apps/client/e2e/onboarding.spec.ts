import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import {
  CLOUD_OWNER_EMAIL,
  FAKE_GOOGLE_URL,
  fakeChurchHubCloud,
} from './helpers/fake-church-hub-cloud'

/**
 * T-038: a new install opens on an onboarding (language and theme, the pages
 * to keep in the side menu, signing in for cloud sync, a summary) before the
 * app.
 */

const SIDEBAR_KEY = 'sidebar_configuration'
const NEXT = /^(Continue|Continuă)$/
const LOCAL_ONLY = /^(Skip cloud setup|Continuă fără cloud)$/
const SIGN_IN = /^(Sign in with Google|Conectează-te cu Google)$/

/** The church named at the sign-in. */
const CHURCH = { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' }

/** Fills in the church's name and city (Romania is the default country). */
async function nameChurch(onboarding: Locator) {
  await onboarding.getByTestId('church-profile-name').fill(CHURCH.name)
  await onboarding.getByTestId('church-profile-city').fill(CHURCH.city)
}

/** From the welcome step to the sync step. */
async function openCloudStep(page: Page) {
  await page.goto('/')
  const onboarding = page.getByTestId('onboarding')
  await onboarding.getByRole('button', { name: NEXT }).click()
  await onboarding.getByRole('button', { name: NEXT }).click()
  await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
    'aria-valuenow',
    '75',
  )
  await expect(
    onboarding.getByRole('heading', {
      name: /^Church Hub Cloud$/,
    }),
  ).toBeVisible()
  return onboarding
}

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

async function getSidebarConfig(request: APIRequestContext): Promise<string> {
  const res = await request.get(`/api/settings/app_settings/${SIDEBAR_KEY}`)
  const { data } = (await res.json()) as { data: { value: string } | null }
  return data?.value ?? ''
}

test.describe('first-run onboarding', () => {
  let sidebarConfig = ''

  test.beforeEach(async ({ page, request }) => {
    sidebarConfig = await getSidebarConfig(request)
    await setSetting(request, 'onboarding_pending', 'true')
    // The sync step reads the cloud status: this PC has no cloud sync.
    await fakeChurchHubCloud(page)
  })

  // Leave the shared test database as the other specs expect it.
  test.afterEach(async ({ request }) => {
    await setSetting(request, 'onboarding_pending', 'false')
    if (sidebarConfig) await setSetting(request, SIDEBAR_KEY, sidebarConfig)
  })

  test('picks the pages the side menu keeps, step by step', async ({
    page,
  }) => {
    await page.goto('/')
    const onboarding = page.getByTestId('onboarding')
    await expect(onboarding).toBeVisible()
    const progress = onboarding.getByRole('progressbar')
    await expect(progress).toHaveAttribute('aria-valuenow', '25')
    await expect(
      onboarding.getByRole('heading', {
        name: /^(Welcome to Church Hub|Bun venit în Church Hub)$/,
      }),
    ).toBeVisible()

    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(progress).toHaveAttribute('aria-valuenow', '50')
    const gallery = onboarding.getByTestId('onboarding-feature-gallery')
    const livestream = onboarding.getByTestId('onboarding-feature-livestream')
    await expect(gallery.getByRole('checkbox')).toBeChecked()
    await gallery.click()
    await livestream.click()
    await expect(gallery.getByRole('checkbox')).not.toBeChecked()

    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(progress).toHaveAttribute('aria-valuenow', '75')
    await onboarding.getByRole('button', { name: LOCAL_ONLY }).click()
    await expect(progress).toHaveAttribute('aria-valuenow', '100')
    const summary = onboarding.getByTestId('onboarding-summary')
    await expect(summary).toContainText(/(Songs|Cântări)/)
    await expect(summary).not.toContainText(/(Gallery|Galerie)/)

    await onboarding
      .getByRole('button', {
        name: /^(Open Church Hub|Deschide Church Hub)$/,
      })
      .click()
    await expect(onboarding).toHaveCount(0)
    const menu = page.getByRole('navigation').first()
    await expect(
      menu.getByRole('link', { name: /^(Songs|Cântări)/ }),
    ).toBeVisible()
    await expect(
      menu.getByRole('link', { name: /^(Gallery|Galerie)/ }),
    ).toHaveCount(0)
    await expect(
      menu.getByRole('link', { name: /^(Livestream|Transmisiune live)/ }),
    ).toHaveCount(0)

    // Done once: it doesn't come back.
    await page.reload()
    await expect(
      menu.getByRole('link', { name: /^(Songs|Cântări)/ }),
    ).toBeVisible()
    await expect(page.getByTestId('onboarding')).toHaveCount(0)
  })

  test('Skip opens the app with the side menu as it was', async ({ page }) => {
    await page.goto('/')
    const onboarding = page.getByTestId('onboarding')
    await onboarding
      .getByRole('button', { name: /^(Skip setup|Sari peste configurare)$/ })
      .click()
    await expect(onboarding).toHaveCount(0)
    await expect(
      page
        .getByRole('navigation')
        .first()
        .getByRole('link', { name: /^(Gallery|Galerie)/ }),
    ).toBeVisible()
  })

  // The wizard's Back / Continue row stays pinned to the window's bottom edge;
  // only the step scrolls. A short desktop window and a phone, where the
  // pages step is taller than the screen.
  for (const viewport of [
    { width: 1200, height: 700 },
    { width: 390, height: 844 },
  ]) {
    test(`keeps Back and Continue on screen at ${viewport.width}×${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await page.goto('/')
      const onboarding = page.getByTestId('onboarding')
      const next = onboarding.getByRole('button', { name: NEXT })
      await next.click()
      await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '50',
      )

      const back = onboarding.getByRole('button', { name: /^(Back|Înapoi)$/ })
      await expect(back).toBeInViewport({ ratio: 1 })
      await expect(next).toBeInViewport({ ratio: 1 })

      // The last page in the list is under the footer or below the fold;
      // scrolling to it keeps the buttons where they are.
      const lastFeature = onboarding
        .locator('[data-testid^="onboarding-feature-"]')
        .last()
      await lastFeature.scrollIntoViewIfNeeded()
      await expect(lastFeature).toBeInViewport({ ratio: 1 })
      await expect(back).toBeInViewport({ ratio: 1 })
      await expect(next).toBeInViewport({ ratio: 1 })

      // Scrolled back to the top, the buttons still answer without scrolling.
      await onboarding.evaluate((scroller) => scroller.scrollTo(0, 0))
      await expect(next).toBeInViewport({ ratio: 1 })
      await next.click()
      await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '75',
      )
    })
  }

  test('the pages step scrolls on a phone, under the pinned buttons', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const onboarding = page.getByTestId('onboarding')
    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(
      onboarding.getByTestId('onboarding-feature-gallery'),
    ).toBeVisible()

    const overflows = await onboarding.evaluate(
      (scroller) => scroller.scrollHeight > scroller.clientHeight,
    )
    expect(overflows).toBe(true)
  })
  test('the welcome step shows which language and theme are chosen', async ({
    page,
  }) => {
    await page.goto('/')
    const onboarding = page.getByTestId('onboarding')
    const chosen = onboarding.locator('button[aria-pressed="true"]').first()
    const other = onboarding.locator('button[aria-pressed="false"]').first()
    const colorOf = (button: Locator) =>
      button.evaluate((el) => getComputedStyle(el).color)
    expect(await colorOf(chosen)).not.toBe(await colorOf(other))
  })

  test('the sync step says why signing in waits: the church needs a name and a city', async ({
    page,
  }) => {
    const onboarding = await openCloudStep(page)
    const signIn = onboarding.getByRole('button', { name: SIGN_IN })
    const hint = onboarding.getByTestId('onboarding-cloud-needs-name')
    await expect(signIn).toBeDisabled()
    await expect(hint).toBeVisible()

    await onboarding.getByTestId('church-profile-name').fill(CHURCH.name)
    await expect(hint).toBeVisible()
    await onboarding.getByTestId('church-profile-city').fill(CHURCH.city)
    await expect(hint).toHaveCount(0)
    await expect(signIn).toBeEnabled()
  })

  test('the sync step: using only this computer leaves cloud sync off', async ({
    page,
    request,
  }) => {
    const cloud = await fakeChurchHubCloud(page, { status: 200, body: {} })
    const onboarding = await openCloudStep(page)
    await expect(
      onboarding.getByRole('button', { name: SIGN_IN }),
    ).toBeVisible()
    await expect(onboarding.getByRole('button', { name: NEXT })).toHaveCount(0)
    // Signing in later is on its own settings page now.
    await expect(onboarding).toContainText(
      /(Settings › Church Hub Cloud|Setări › Church Hub Cloud)\./,
    )
    await expect(onboarding).not.toContainText(/Backup ›|Copie de rezervă ›/)

    await onboarding.getByRole('button', { name: LOCAL_ONLY }).click()
    await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
    await onboarding
      .getByRole('button', {
        name: /^(Open Church Hub|Deschide Church Hub)$/,
      })
      .click()
    await expect(onboarding).toHaveCount(0)

    expect(cloud.signInBodies).toEqual([])
    const status = (await (await request.get('/api/sync/status')).json()).data
    expect(status.cloud).toBeNull()
  })

  test('the sync step: Sign in with Google opens the sign-in and shows sync on', async ({
    page,
  }) => {
    const cloud = await fakeChurchHubCloud(page)
    const onboarding = await openCloudStep(page)
    // The sign-in waits for the church's name and city.
    await expect(
      onboarding.getByRole('button', { name: SIGN_IN }),
    ).toBeDisabled()
    await expect(
      onboarding.getByTestId('church-profile-country'),
    ).toHaveAttribute('data-value', 'RO')
    await nameChurch(onboarding)

    const popup = page.waitForEvent('popup')
    await onboarding.getByRole('button', { name: SIGN_IN }).click()
    expect((await popup).url()).toBe(FAKE_GOOGLE_URL)
    expect(cloud.signInBodies).toEqual([
      { intent: 'connect', provider: 'google', profile: CHURCH },
    ])

    // The browser sign-in finished: the server now has cloud sync and
    // cloud backups on.
    cloud.sync = 'owned'
    cloud.backupOn = true
    cloud.profile = {
      ...CHURCH,
      slug: 'biserica-emanuel-arad',
      pageUrl: 'https://hub.example.com/biserica-emanuel-arad',
    }
    const connected = onboarding.getByTestId('onboarding-cloud-connected')
    await expect(connected).toContainText(CLOUD_OWNER_EMAIL)
    await expect(
      connected.getByTestId('onboarding-cloud-backups-on'),
    ).toBeVisible()
    // The church's page address, from the slug its name and city gave it.
    await expect(connected.getByTestId('onboarding-cloud-page')).toContainText(
      'hub.example.com/biserica-emanuel-arad',
    )
    await expect(
      onboarding.getByRole('button', { name: LOCAL_ONLY }),
    ).toHaveCount(0)
    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
  })

  test('the sync step: a failed sign-in says so, and this computer alone still works', async ({
    page,
  }) => {
    await fakeChurchHubCloud(page, {
      status: 503,
      body: { error: 'not_configured' },
    })
    const onboarding = await openCloudStep(page)
    await nameChurch(onboarding)

    await onboarding.getByRole('button', { name: SIGN_IN }).click()
    await expect(onboarding.getByRole('alert')).toContainText(
      /(Couldn’t sign in|Conectarea nu a reușit)/,
    )
    await expect(
      onboarding.getByRole('button', { name: SIGN_IN }),
    ).toBeEnabled()

    await onboarding.getByRole('button', { name: LOCAL_ONLY }).click()
    await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
  })
})
