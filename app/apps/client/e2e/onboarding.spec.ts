import { type APIRequestContext, expect, test } from '@playwright/test'

import { fakeChurchHubCloud } from './helpers/fake-church-hub-cloud'

/**
 * T-038: a new install opens on an onboarding (language and theme, the pages
 * to keep in the side menu, signing in for cloud sync, the church's name
 * once signed in, a summary) before the app.
 */

const SIDEBAR_KEY = 'sidebar_configuration'
const NEXT = /^(Continue|Continuă)$/
const LOCAL_ONLY =
  /^(Use only on this computer|Folosește doar pe acest calculator)$/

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
    await expect(progress).toHaveAttribute('aria-valuenow', '20')
    await expect(
      onboarding.getByRole('heading', {
        name: /^(Welcome to Church Hub|Bun venit în Church Hub)$/,
      }),
    ).toBeVisible()

    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(progress).toHaveAttribute('aria-valuenow', '40')
    const gallery = onboarding.getByTestId('onboarding-feature-gallery')
    const livestream = onboarding.getByTestId('onboarding-feature-livestream')
    await expect(gallery.getByRole('checkbox')).toBeChecked()
    await gallery.click()
    await livestream.click()
    await expect(gallery.getByRole('checkbox')).not.toBeChecked()

    await onboarding.getByRole('button', { name: NEXT }).click()
    await expect(progress).toHaveAttribute('aria-valuenow', '60')
    // Without the sign-in there is no church to name: straight to Ready.
    await onboarding.getByRole('button', { name: LOCAL_ONLY }).click()
    await expect(progress).toHaveAttribute('aria-valuenow', '100')
    await expect(onboarding.getByTestId('onboarding-church')).toHaveCount(0)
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
})
