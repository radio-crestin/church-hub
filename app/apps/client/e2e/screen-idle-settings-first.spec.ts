import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { label } from './helpers/background-media'

/**
 * Settings → Screens puts what a screen shows when nothing is live first on
 * its card, right under its window button: the clock on the empty slide and
 * "close the window when nothing is shown". It used to sit below the slides
 * and beside the template gallery, out of view on a laptop and far down on
 * a phone, though it is why a projector shows the desktop instead of the
 * clock. The clock switch must also reach the projector. Each test makes
 * its own screen.
 */

// A laptop: where the switches sat out of view.
const VIEWPORTS = { desktop: { width: 1280, height: 720 } }
const TIME_TEXT = /^\d{1,2}:\d{2}(:\d{2})?$/

async function createScreen(request: APIRequestContext) {
  const response = await request.post('/api/screens', {
    data: { name: `E2E Idle first ${Date.now()}`, type: 'primary' },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.id as number
}

async function openCard(page: Page, id: number): Promise<Locator> {
  await page.goto(`/settings/screens?screen=${id}`)
  const card = page.locator(
    `[data-testid="screen-card"][data-screen-id="${id}"]`,
  )
  await expect(card).toBeVisible({ timeout: 10000 })
  return card
}

/** Where the page's visible area ends: above the phone's tab bar, if any. */
async function visibleBottom(page: Page, viewportHeight: number) {
  const tabBar = page.getByTestId('mobile-tab-bar')
  if (!(await tabBar.isVisible())) return viewportHeight
  return (await tabBar.boundingBox())!.y
}

async function readScreen(request: APIRequestContext, id: number) {
  const response = await request.get(`/api/screens/${id}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data
}

async function closesWhenEmpty(request: APIRequestContext, id: number) {
  return (await readScreen(request, id)).closeOnEscape as boolean
}

async function idleClockOn(request: APIRequestContext, id: number) {
  return !!(await readScreen(request, id)).contentConfigs.empty.clockEnabled
}

test.describe('What a screen shows when nothing is live comes first', () => {
  let screenId: number

  test.beforeEach(async ({ request }) => {
    screenId = await createScreen(request)
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`/api/screens/${screenId}`)
  })

  for (const [device, viewport] of Object.entries(VIEWPORTS)) {
    test(`on a ${device}, both switches are in view without scrolling, above the slides, and save`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize(viewport)
      const card = await openCard(page, screenId)
      const idle = card.getByTestId('screen-group-idle')
      await expect(
        idle.getByText(label('settings', 'sections.screens.groups.idle')),
      ).toBeVisible()

      const bottom = await visibleBottom(page, viewport.height)
      for (const key of ['idle.clock', 'closeOnEscape']) {
        const toggle = idle.getByRole('switch', {
          name: label('settings', `sections.screens.${key}.label`),
        })
        await expect(toggle).toBeInViewport({ ratio: 1 })
        const box = (await toggle.boundingBox())!
        expect(box.y + box.height, key).toBeLessThanOrEqual(bottom)
        // Never squeezed into a narrow column: a label wraps to two lines at most.
        const name = idle.getByText(
          label('settings', `sections.screens.${key}.label`),
          { exact: true },
        )
        expect((await name.boundingBox())!.height, key).toBeLessThan(48)
      }

      // First on the card: above the slides and the template gallery.
      const idleBox = (await idle.boundingBox())!
      const slidesBox = (await card
        .getByTestId('screen-theme-slides')
        .boundingBox())!
      expect(idleBox.y + idleBox.height).toBeLessThanOrEqual(slidesBox.y)

      const toggle = card.getByTestId('screen-close-on-escape')
      const initially = await closesWhenEmpty(request, screenId)
      for (const expected of [!initially, initially]) {
        await toggle.click()
        await expect
          .poll(() => closesWhenEmpty(request, screenId))
          .toBe(expected)
        await expect(toggle).toHaveAttribute('aria-checked', String(expected))
      }

      // The clock on the empty slide saves and shows on the projector (T-159).
      await request.post('/api/presentation/clear-temporary')
      const projector = await page.context().newPage()
      await projector.goto(`/screen/${screenId}`)
      const clock = projector.getByText(TIME_TEXT).filter({ visible: true })
      const clockToggle = card.getByTestId('screen-idle-clock')
      const clockInitially = await idleClockOn(request, screenId)
      for (const expected of [!clockInitially, clockInitially]) {
        await clockToggle.click()
        await expect.poll(() => idleClockOn(request, screenId)).toBe(expected)
        await expect(clock).toHaveCount(expected ? 1 : 0, { timeout: 10000 })
      }
      await projector.close()
    })
  }
})
