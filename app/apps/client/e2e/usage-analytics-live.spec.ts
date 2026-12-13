import { expect, test } from '@playwright/test'

import {
  interceptPostHog,
  type PostHogTraffic,
} from './helpers/posthog-traffic'
import {
  answer,
  deviceId,
  forgetAnswer,
  SETTLE_MS,
  setUsageData,
} from './helpers/usage-data'

/**
 * A usage-data answer reaches every open window at once (the privacy fix):
 * a no in one window of a browser stops its others and deletes its id; the
 * installation's switch turned off stops every open device, over the
 * WebSocket. And a device starts sending only on what the server answered in
 * this session, never on an answer saved from before.
 */

const starts = (traffic: PostHogTraffic) =>
  traffic.events.filter(({ event }) => event === 'app_started').length

/** Waits out what was already on its way, then counts only what follows. */
async function quietFrom(traffic: PostHogTraffic, wait: () => Promise<void>) {
  await wait()
  traffic.requests.length = 0
  traffic.events.length = 0
}

test.describe('Usage-data answers, live', () => {
  test.afterEach(async ({ page }) => {
    // As auth.setup.ts leaves it: off for every other spec.
    await setUsageData(page, false)
  })

  test("a no in one window stops the browser's other open windows and deletes its id at once", async ({
    page,
    context,
  }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await answer(page, true)
    const other = await context.newPage()
    const otherTraffic = await interceptPostHog(other)
    await other.goto('/settings/about')
    await expect.poll(() => starts(otherTraffic), { timeout: 20000 }).toBe(1)

    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('device-usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(await deviceId(page)).toBeNull()

    await quietFrom(otherTraffic, () => other.waitForTimeout(SETTLE_MS))
    await other.locator('a[href="/settings/privacy"]').first().click()
    await other.keyboard.press('PageDown')
    await other.waitForTimeout(SETTLE_MS)
    expect(otherTraffic.requests).toEqual([])
    expect(traffic.events.length).toBeGreaterThan(0)
    await other.close()
  })

  test('the switch turned off on one device stops every other open device at once', async ({
    page,
    context,
    browser,
  }) => {
    await setUsageData(page, true)
    const phone = await browser.newContext({
      storageState: await context.storageState(),
    })
    const phonePage = await phone.newPage()
    const phoneTraffic = await interceptPostHog(phonePage)
    await forgetAnswer(phonePage)
    await answer(phonePage, true)
    await expect.poll(() => starts(phoneTraffic), { timeout: 20000 }).toBe(1)

    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')

    await quietFrom(phoneTraffic, () => phonePage.waitForTimeout(SETTLE_MS))
    await phonePage.locator('a[href="/settings/privacy"]').first().click()
    await phonePage.keyboard.press('PageDown')
    await phonePage.waitForTimeout(SETTLE_MS)
    expect(phoneTraffic.requests).toEqual([])
    await phone.close()
  })

  test('nothing starts on a saved yes until the server answers in this session', async ({
    page,
  }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await answer(page, true)
    await expect.poll(() => starts(traffic), { timeout: 20000 }).toBe(1)

    // The server out of reach on the next load: the yes saved here starts nothing.
    await page.route('**/api/analytics', (route) => route.abort())
    await page.reload()
    await page.waitForTimeout(SETTLE_MS)
    expect(starts(traffic)).toBe(1)

    // It answers (asked again every 2 s): PostHog starts.
    await page.unroute('**/api/analytics')
    await expect.poll(() => starts(traffic), { timeout: 20000 }).toBe(2)
  })

  test('after a no, nothing more reaches PostHog: not what was queued before it, no flags, no scripts, no events', async ({
    page,
  }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page, { recording: true })
    await forgetAnswer(page)
    await answer(page, true)
    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('device-usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(SETTLE_MS)

    const atNo = traffic.requests.length
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await page.waitForTimeout(SETTLE_MS)
    // Not even the press on the switch, or the recording up to it, both
    // captured before the no and still queued.
    expect(traffic.requests.slice(atNo)).toEqual([])

    const afterThat = traffic.requests.length
    await page.locator('a[href="/settings/about"]').first().click()
    await page.keyboard.press('PageDown')
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('E2E error after a no')
      })
    })
    await page.waitForTimeout(SETTLE_MS)
    expect(traffic.requests.slice(afterThat)).toEqual([])
  })

  test('a no in Settings stops this window at once, even while its server does not answer', async ({
    page,
  }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page, { recording: true })
    await forgetAnswer(page)
    await answer(page, true)
    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('device-usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(SETTLE_MS)

    await page.route('**/api/analytics', (route) => route.abort())
    const atNo = traffic.requests.length
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await page.locator('a[href="/settings/about"]').first().click()
    await page.keyboard.press('PageDown')
    await page.waitForTimeout(SETTLE_MS)
    expect(traffic.requests.slice(atNo)).toEqual([])
  })

  test('a page with no WebSocket stops at its next check once the switch is off', async ({
    page,
  }) => {
    await setUsageData(page, true)
    // No announcement can reach this page: its WebSocket goes nowhere.
    await page.routeWebSocket(/.*/, () => {})
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await answer(page, true)
    await expect.poll(() => starts(traffic), { timeout: 20000 }).toBe(1)

    await setUsageData(page, false)
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    )
    await quietFrom(traffic, () => page.waitForTimeout(SETTLE_MS))
    await page.locator('a[href="/settings/privacy"]').first().click()
    await page.keyboard.press('PageDown')
    await page.waitForTimeout(SETTLE_MS)
    expect(traffic.requests).toEqual([])
  })
})
