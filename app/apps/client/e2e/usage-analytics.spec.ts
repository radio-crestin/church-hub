import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { interceptPostHog } from './helpers/posthog-traffic'
import {
  answer,
  deviceId,
  forgetAnswer,
  prompt,
  SETTLE_MS,
  setUsageData,
} from './helpers/usage-data'
import {
  CLIENT_EVENTS,
  COMMON_PROPERTIES,
  POSTHOG_PROPERTIES,
  POSTHOG_PROPERTY_PREFIXES,
} from '../src/features/analytics/analyticsEvents'

/**
 * Anonymous usage data is opt-in, per device (T-195, then the privacy fix):
 * nothing reaches PostHog before this browser's user says yes, nor after a
 * no, nor while the installation's switch is off; after a yes, presses go as
 * `button_pressed` / `shortcut_used` under the device's random id, with only
 * the properties analyticsEvents.ts allows and every secret scrubbed.
 * Projection screens never ask. PostHog is answered here, so nothing leaves
 * the machine.
 */

const TYPED_TEXT = 'SecretLyricLine 192.168.1.77'

function allowedProperty(event: string, key: string): boolean {
  const own = (CLIENT_EVENTS as Record<string, readonly string[]>)[event] ?? []
  const prefix = (POSTHOG_PROPERTY_PREFIXES as Record<string, string>)[event]
  return (
    own.includes(key) ||
    (COMMON_PROPERTIES as readonly string[]).includes(key) ||
    (POSTHOG_PROPERTIES as readonly string[]).includes(key) ||
    (!!prefix && key.startsWith(prefix))
  )
}

const SECRETS = [
  ['#t=', 'tokT1x9'],
  ['?token=', 'tokQ2y8'],
  ['&s=', 'tokS3z7'],
  ['#remote=', 'tokR4w6'],
  ['/api/auth/user/', 'signIn5v5'],
  ['Bearer ', 'bearer6u4.sig'],
  ['password=', 'hunter7t3'],
  ['cookie: ', 'sid8s2'],
  ['mail ', 'ion.pop@example.ro'],
  // A key's shape, built here so the secret scanner sees no key in the code.
  ['key ', `sk-${'test'.repeat(5)}`],
  ['ip ', '192.168.1.77'],
  ['ip6 ', 'fe80::1c2:3d'],
  ['dir ', 'C:\\Users\\Maria\\Documents'],
  ['dir ', '/home/maria/songs'],
  ['dir ', '/Users/maria/Library'],
  ['deviceToken: ', 'devTok9a8'],
  ['auth_token=', 'authTok1b2'],
  ['"session_token":"', 'sesTok3c4'],
  ['newPassword=', 'newPwd5e6'],
  ['relay /signal/', 'sigRoom7f8'],
  ['link /listen/', 'h1listen9g0'],
] as const

test.afterEach(async ({ page }) => {
  // As auth.setup.ts leaves it: off for every other spec.
  await setUsageData(page, false)
})

test('asks once and sends nothing before a yes; after a yes, only allowed properties, never typed text or secrets (after a no: usage-analytics-live)', async ({
  page,
  baseURL,
}) => {
  await setUsageData(page, true)
  await setAppLanguage(page, 'en')
  const traffic = await interceptPostHog(page)
  await forgetAnswer(page)
  await expect(prompt(page)).toBeVisible()

  await test.step('a projection screen never asks; nothing goes before an answer', async () => {
    await page.goto('/screen/1')
    // Nothing may be sent or asked: longer than a batch waits.
    await page.waitForTimeout(SETTLE_MS)
    await expect(prompt(page)).toHaveCount(0)
    expect(traffic.requests).toEqual([])
  })

  await test.step('after a yes, presses go under the device id with only the allowed properties', async () => {
    await page.goto('/settings/about')
    await answer(page, true)
    const id = await deviceId(page)
    expect(id).toMatch(/^[0-9a-f-]{36}$/)

    await page.goto('/songs')
    const search = page.getByPlaceholder(/search/i).first()
    await expect(search).toBeVisible({ timeout: 15000 })
    await search.fill(TYPED_TEXT)
    await search.press('PageDown') // typed in a field: not a shortcut
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('PageDown')
    // The Privacy link is pressed the moment its page is drawn, before the
    // router says it has arrived there: still a press on that page.
    await page.evaluate(() => {
      new MutationObserver((_, watch) => {
        const link = document.querySelector<HTMLElement>(
          'a[href="/settings/privacy"]',
        )
        if (!link) return
        watch.disconnect()
        link.click()
      }).observe(document.body, { childList: true, subtree: true })
    })
    await page.locator('a[href="/settings"]').first().click()
    await expect(page.getByTestId('privacy-policy')).toBeVisible()

    // Both presses: they can go in two batches.
    const sentTimes = (event: string) =>
      traffic.events.filter((e) => e.event === event).length
    await expect
      .poll(() => sentTimes('button_pressed'), { timeout: 20000 })
      .toBeGreaterThanOrEqual(2)
    await expect.poll(() => sentTimes('shortcut_used')).toBeGreaterThan(0)
    await expect.poll(() => sentTimes('$pageview')).toBeGreaterThan(0)

    for (const { event, properties } of traffic.events) {
      expect(Object.keys(CLIENT_EVENTS), `event ${event}`).toContain(event)
      for (const key of Object.keys(properties)) {
        expect(allowedProperty(event, key), `${event}.${key}`).toBe(true)
      }
      expect(properties.distinct_id, `${event} distinct_id`).toBe(id)
      expect(properties.$process_person_profile).toBe(false)
      expect(properties.$ip).toBeNull()
      expect(properties.$geoip_disable).toBe(true)
    }

    // A press is counted on the page it happened on: the Settings link on
    // the songs page, then the Privacy link on a settings page.
    const presses = traffic.events
      .filter((e) => e.event === 'button_pressed')
      .map((e) => e.properties)
    expect(presses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'a',
          feature: 'songs',
          route: '/songs',
        }),
        expect.objectContaining({ role: 'a', feature: 'settings' }),
      ]),
    )
    const shortcuts = traffic.events.filter((e) => e.event === 'shortcut_used')
    expect(shortcuts).toHaveLength(1)
    expect(shortcuts[0]?.properties).toMatchObject({
      shortcut: 'PageDown',
      scope: 'app',
      route: '/songs',
    })
    const sent = JSON.stringify(traffic.events)
    expect(sent).not.toContain('SecretLyricLine')
    expect(sent).not.toContain('192.168.1.77')
    expect(sent).not.toContain(new URL(baseURL ?? '').host)
  })

  await test.step('secrets in an error never reach PostHog', async () => {
    const message = SECRETS.map(([before, secret]) => before + secret).join(' ')
    await page.evaluate((text) => {
      setTimeout(() => {
        throw new Error(text)
      })
    }, message)
    await expect
      .poll(() => traffic.events.map(({ event }) => event), { timeout: 20000 })
      .toContain('$exception')

    const sent = JSON.stringify(traffic.events)
    for (const [, secret] of SECRETS) expect(sent).not.toContain(secret)
    expect(sent.toLowerCase()).not.toContain('maria')
  })
})
