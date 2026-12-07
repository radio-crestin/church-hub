import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * T-038: a new install opens on an onboarding (language and theme, the pages
 * to keep in the side menu, signing in for cloud sync, a summary) before the
 * app.
 */

const SIDEBAR_KEY = 'sidebar_configuration'
const NEXT = /^(Next|Continuă)$/
const LOCAL_ONLY =
  /^(Use only on this computer|Folosește doar pe acest calculator)$/
const SIGN_IN = /^(Sign in with Google|Conectează-te cu Google)$/
const OWNER_EMAIL = 'owner@example.com'
/** Where the mocked sign-in sends the browser; never reached for real. */
const GOOGLE_URL = 'https://accounts.google.com/o/oauth2/v2/auth?e2e=onboarding'

/** The sync status the page reads: no cloud sync, or on and owned. */
function syncStatus(connected: boolean) {
  return {
    enabled: connected,
    transport: 'cloud',
    cloud: connected
      ? {
          churchId: 'e2eOnboardChurch',
          serviceUrl: 'https://sync.example.com',
          seq: 0,
          ownerEmail: OWNER_EMAIL,
          serverConflict: null,
        }
      : null,
    ownerSession: connected
      ? { email: OWNER_EMAIL, expiresAt: Date.now() + 3_600_000 }
      : null,
    connected,
    accountEmail: null,
    pollIntervalMinutes: 5,
    lastSyncAt: null,
    lastError: null,
    pendingCount: 0,
    unseenUpdatesCount: 0,
  }
}

/**
 * Stands in for the cloud: the page sees the status `cloudOn` says, and the
 * sign-in endpoint answers `signIn`; the requests it got are kept.
 */
async function fakeCloud(
  page: Page,
  signIn: { status: number; body: unknown },
) {
  const state = { cloudOn: false, signInBodies: [] as unknown[] }
  await page.route('**/api/sync/status', (route) =>
    route.fulfill({ json: { data: syncStatus(state.cloudOn) } }),
  )
  // The same sign-in signs in to cloud backup too.
  await page.route('**/api/backup/cloud/status', (route) =>
    route.fulfill({
      json: {
        data: {
          available: true,
          signedIn: state.cloudOn,
          email: state.cloudOn ? OWNER_EMAIL : null,
          autoBackupEnabled: false,
          intervalHours: 24,
          lastBackupAt: null,
        },
      },
    }),
  )
  // The sign-in asks first whether the backend answers: this one does.
  await page.route('**/api/backend/check?*', (route) =>
    route.fulfill({ json: { data: { answers: true } } }),
  )
  await page.route('**/api/sync/cloud/owner/sign-in', (route) => {
    state.signInBodies.push(route.request().postDataJSON())
    return route.fulfill({ status: signIn.status, json: signIn.body })
  })
  return state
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
    await page.route('**/api/sync/status', (route) =>
      route.fulfill({ json: { data: syncStatus(false) } }),
    )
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
        name: /^(Start using Church Hub|Începe să folosești Church Hub)$/,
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
    await expect(menu.getByRole('link', { name: /^Live Stream/ })).toHaveCount(
      0,
    )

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
      .getByRole('button', { name: /^(Skip for now|Sari peste)$/ })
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
  test('the sync step: using only this computer leaves cloud sync off', async ({
    page,
    request,
  }) => {
    const cloud = await fakeCloud(page, { status: 200, body: {} })
    const onboarding = await openCloudStep(page)
    await expect(
      onboarding.getByRole('button', { name: SIGN_IN }),
    ).toBeVisible()
    await expect(onboarding.getByRole('button', { name: NEXT })).toHaveCount(0)

    await onboarding.getByRole('button', { name: LOCAL_ONLY }).click()
    await expect(onboarding.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
    await onboarding
      .getByRole('button', {
        name: /^(Start using Church Hub|Începe să folosești Church Hub)$/,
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
    const cloud = await fakeCloud(page, {
      status: 200,
      body: { data: { authUrl: GOOGLE_URL } },
    })
    await page
      .context()
      .route('https://accounts.google.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<p>Google</p>' }),
      )
    const onboarding = await openCloudStep(page)

    const popup = page.waitForEvent('popup')
    await onboarding.getByRole('button', { name: SIGN_IN }).click()
    expect((await popup).url()).toBe(GOOGLE_URL)
    expect(cloud.signInBodies).toEqual([{ intent: 'connect' }])

    // The browser sign-in finished: the server now has cloud sync on.
    cloud.cloudOn = true
    const connected = onboarding.getByTestId('onboarding-cloud-connected')
    await expect(connected).toContainText(OWNER_EMAIL)
    await expect(
      connected.getByTestId('onboarding-cloud-backups-on'),
    ).toBeVisible()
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
    await fakeCloud(page, { status: 503, body: { error: 'not_configured' } })
    const onboarding = await openCloudStep(page)

    await onboarding.getByRole('button', { name: SIGN_IN }).click()
    await expect(onboarding.getByRole('alert')).toContainText(
      /(Signing in isn't available right now|Conectarea nu este disponibilă acum)/,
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
