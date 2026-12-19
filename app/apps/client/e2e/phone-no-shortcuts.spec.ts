import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * A phone has no keys to press (CH-317): its pages show no keyboard shortcut
 * hints, at phone width and on a touch screen of any width (a phone turned
 * sideways gets the computer's layout), and Settings has no Keyboard shortcuts
 * page there. A computer keeps both, but its left sidebar shows no keys.
 */

const PHONE = { width: 390, height: 844 }

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `Fără scurtături ${Date.now()}`,
      slides: [{ content: '<p>Strofa întâi</p>', sortOrder: 0 }],
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

/** Opens each page and requires no keyboard hint to show on it. */
async function expectNoKeyHints(page: Page, paths: string[]) {
  for (const path of paths) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('kbd:visible'), path).toHaveCount(0)
  }
}

test.describe('Phone: no keyboard shortcuts', () => {
  test('a phone-width page shows no shortcut hints; a computer does', async ({
    page,
    request,
  }) => {
    const songId = await createSong(request)
    const pages = ['/songs', `/songs/${songId}`, '/bible', '/present']

    await test.step('desktop: the hints show', async () => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(`/songs/${songId}`)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('kbd:visible').first()).toBeVisible()
      // The left sidebar names its pages, without their keys.
      await expect(page.locator('aside a[href="/bible"]')).toBeVisible()
      await expect(page.locator('aside kbd')).toHaveCount(0)
    })

    await test.step('phone width: none show', async () => {
      await page.setViewportSize(PHONE)
      await expectNoKeyHints(page, pages)
    })
  })

  test('a touch screen shows no hints and no Keyboard shortcuts settings', async ({
    browser,
    request,
  }, testInfo) => {
    const songId = await createSong(request)
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL as string,
      storageState: testInfo.project.use.storageState,
      viewport: PHONE,
      hasTouch: true,
      isMobile: true,
    })
    const page = await context.newPage()
    try {
      await expectNoKeyHints(page, ['/songs', `/songs/${songId}`, '/bible'])

      await page.goto('/settings')
      await expect(
        page.locator('a[href="/settings/appearance"]').first(),
      ).toBeAttached()
      await expect(page.locator('a[href="/settings/shortcuts"]')).toHaveCount(0)

      await page.goto('/settings/shortcuts')
      await expect(page).not.toHaveURL(/\/settings\/shortcuts/)

      // Turned sideways: the computer's layout, still no keys.
      await page.setViewportSize({ width: 844, height: 390 })
      await expectNoKeyHints(page, ['/songs', `/songs/${songId}`, '/bible'])
    } finally {
      await context.close()
    }
  })

  test('a computer still has Keyboard shortcuts in Settings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/settings/shortcuts')
    await expect(page).toHaveURL(/\/settings\/shortcuts/)
    await expect(
      page.locator('a[href="/settings/shortcuts"]').first(),
    ).toBeVisible()
  })
})
