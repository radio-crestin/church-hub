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
 * A usage-data answer takes effect at once (the privacy fix): a no stops
 * this window, even what it had queued, and deletes its id; the
 * installation's switch turned off stops every open device, over the
 * WebSocket.
 */

const starts = (traffic: PostHogTraffic) =>
  traffic.events.filter(({ event }) => event === 'app_started').length

/** Waits out what was already on its way, then counts only what follows. */
async function quietFrom(traffic: PostHogTraffic, wait: () => Promise<void>) {
  await wait()
  traffic.requests.length = 0
  traffic.events.length = 0
}

test.afterEach(async ({ page }) => {
  // As auth.setup.ts leaves it: off for every other spec.
  await setUsageData(page, false)
})

test('a no stops this window at once, queued data included; the switch turned off stops every other open device', async ({
  page,
  context,
  browser,
}) => {
  // Four quiet spells of SETTLE_MS (16 s) by design, plus two devices' six
  // app loads, each 3 to 7 s to the prompt on Windows CI: more than 30 s.
  test.slow()
  await setUsageData(page, true)
  const traffic = await interceptPostHog(page, { recording: true })
  await forgetAnswer(page)
  await answer(page, true)
  // Another device of the church, said yes too.
  const phone = await browser.newContext({
    storageState: await context.storageState(),
  })
  const phonePage = await phone.newPage()
  const phoneTraffic = await interceptPostHog(phonePage)
  await forgetAnswer(phonePage)
  await answer(phonePage, true)
  await expect.poll(() => starts(phoneTraffic), { timeout: 20000 }).toBe(1)

  await test.step('after a no, nothing more reaches PostHog: not what was queued before it, no flags, no scripts, no events', async () => {
    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('device-usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    // What the page sends as it opens is out by then.
    await page.waitForTimeout(SETTLE_MS)

    const atNo = traffic.requests.length
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(await deviceId(page)).toBeNull()
    await page.locator('a[href="/settings/about"]').first().click()
    await page.keyboard.press('PageDown')
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('E2E error after a no')
      })
    })
    // Nothing may be sent: longer than a batch waits.
    await page.waitForTimeout(SETTLE_MS)
    // Not even the press on the switch, or the recording up to it, both
    // captured before the no and still queued.
    expect(traffic.requests.slice(atNo)).toEqual([])
  })

  await test.step('the switch turned off here stops the other device at once', async () => {
    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')

    await quietFrom(phoneTraffic, () => phonePage.waitForTimeout(SETTLE_MS))
    await phonePage.locator('a[href="/settings/privacy"]').first().click()
    await phonePage.keyboard.press('PageDown')
    // Nothing may be sent: longer than a batch waits.
    await phonePage.waitForTimeout(SETTLE_MS)
    expect(phoneTraffic.requests).toEqual([])
  })
  await phone.close()
})
