import { gunzipSync } from 'node:zlib'
import { expect, type Page, type Request, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  CLIENT_EVENTS,
  COMMON_PROPERTIES,
  POSTHOG_PROPERTIES,
  POSTHOG_PROPERTY_PREFIXES,
  SHELL_EVENTS,
} from '../src/features/analytics/analyticsEvents'
import { USAGE_DATA_ANSWER_KEY } from '../src/features/analytics/services/usageDataAnswerKey'

/**
 * Anonymous usage data is opt-in, per device (T-195, then the privacy fix):
 * nothing reaches PostHog before this browser's user says yes, nor after a
 * no, nor while the installation's switch is off; after a yes, presses go as
 * `button_pressed` / `shortcut_used` under the device's random id, with only
 * the properties analyticsEvents.ts allows and every secret scrubbed.
 * Projection screens never ask. PostHog is answered here, so nothing leaves
 * the machine.
 */

interface CapturedEvent {
  event: string
  properties: Record<string, unknown>
}

interface PostHogTraffic {
  requests: string[]
  events: CapturedEvent[]
}

const TYPED_TEXT = 'SecretLyricLine 192.168.1.77'
const ERROR_WHILE_OFF = 'E2E error while usage data is off'

function decodeBody(request: Request): unknown[] {
  const buffer = request.postDataBuffer()
  if (!buffer?.length) return []
  let text: string
  try {
    text = gunzipSync(buffer).toString('utf8')
  } catch {
    text = buffer.toString('utf8')
  }
  if (text.startsWith('data=')) {
    text = Buffer.from(decodeURIComponent(text.slice(5)), 'base64').toString(
      'utf8',
    )
  }
  const parsed = JSON.parse(text) as unknown
  if (Array.isArray(parsed)) return parsed
  const batch = (parsed as { batch?: unknown[] }).batch
  return batch ?? [parsed]
}

/**
 * Answers every PostHog request and keeps what was sent. The page looks like
 * a person's browser, not an automated one: PostHog drops a bot's events.
 */
async function interceptPostHog(page: Page): Promise<PostHogTraffic> {
  const traffic: PostHogTraffic = { requests: [], events: [] }
  await page.addInitScript(() => {
    const ua = navigator.userAgent.replace('HeadlessChrome', 'Chrome')
    Object.defineProperty(Navigator.prototype, 'webdriver', {
      get: () => false,
    })
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua })
    Object.defineProperty(Navigator.prototype, 'userAgentData', {
      get: () => undefined,
    })
  })
  await page.route(/posthog\.com/, async (route) => {
    const request = route.request()
    traffic.requests.push(request.url())
    if (request.method() === 'POST') {
      for (const item of decodeBody(request)) {
        const { event, properties } = item as CapturedEvent
        if (event) traffic.events.push({ event, properties: properties ?? {} })
      }
    }
    if (request.url().includes('.js')) {
      return route.fulfill({ contentType: 'text/javascript', body: '' })
    }
    if (request.url().includes('/flags')) {
      return route.fulfill({ json: { featureFlags: {}, flags: {} } })
    }
    return route.fulfill({ json: { status: 1 } })
  })
  return traffic
}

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

async function setUsageData(page: Page, enabled: boolean) {
  const response = await page.request.put('/api/analytics', {
    data: { enabled },
  })
  expect(response.ok()).toBeTruthy()
}

/** This browser as one that was never asked (auth.setup.ts answered no for it). */
async function forgetAnswer(page: Page) {
  await page.goto('/settings/about')
  await page.evaluate(
    (key) => localStorage.removeItem(key),
    USAGE_DATA_ANSWER_KEY,
  )
  await page.reload()
}

const prompt = (page: Page) => page.getByTestId('usage-data-prompt')

async function answer(page: Page, yes: boolean) {
  await prompt(page)
    .getByRole('button', { name: yes ? /^(yes|da)$/i : /^(no|nu)$/i })
    .click()
  await expect(prompt(page)).toBeHidden()
}

const deviceId = (page: Page) =>
  page.evaluate(() => localStorage.getItem('church-hub:analytics-device-id'))

/** Long enough for anything PostHog had queued, or would start, to go. */
const SETTLE_MS = 4000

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
] as const

test.describe('Anonymous usage data', () => {
  test.afterEach(async ({ page }) => {
    // As auth.setup.ts leaves it: off for every other spec.
    await setUsageData(page, false)
  })

  test('asks once, and sends nothing before an answer or after a no', async ({
    page,
  }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await expect(prompt(page)).toBeVisible()
    await page.waitForTimeout(SETTLE_MS)
    expect(traffic.requests).toEqual([])

    await answer(page, false)
    await page.locator('a[href="/settings/privacy"]').first().click()
    await page.keyboard.press('PageDown')
    await page.reload()
    await expect(page.getByTestId('privacy-policy')).toBeVisible()
    await expect(prompt(page)).toBeHidden()
    await page.waitForTimeout(SETTLE_MS)
    expect(traffic.requests).toEqual([])
    expect(await deviceId(page)).toBeNull()
  })

  test('after a yes, presses are sent under the device id, with only the allowed properties and never typed text', async ({
    page,
    baseURL,
  }) => {
    await setUsageData(page, true)
    await setAppLanguage(page, 'en')
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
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
    await page.locator('a[href="/settings"]').first().click()
    await page.locator('a[href="/settings/privacy"]').first().click()
    await expect(page.getByTestId('privacy-policy')).toBeVisible()

    await expect
      .poll(() => traffic.events.map((e) => e.event), { timeout: 20000 })
      .toEqual(
        expect.arrayContaining([
          'button_pressed',
          'shortcut_used',
          '$pageview',
        ]),
      )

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

    // Typing a search changes the address, not the page: one page view.
    const songsViews = traffic.events.filter(
      (e) => e.event === '$pageview' && e.properties.route === '/songs',
    )
    expect(songsViews).toHaveLength(1)

    const sent = JSON.stringify(traffic.events)
    expect(sent).not.toContain('SecretLyricLine')
    expect(sent).not.toContain('192.168.1.77')
    expect(sent).not.toContain(new URL(baseURL ?? '').host)
  })

  test('secrets in an error never reach PostHog', async ({ page }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await answer(page, true)
    await expect
      .poll(() => traffic.events.map(({ event }) => event), { timeout: 20000 })
      .toContain('app_started')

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

  test('with the installation switch off nothing goes out, even after a yes', async ({
    page,
  }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await answer(page, true)
    // On: events flow (so "nothing" below means something).
    await expect
      .poll(() => traffic.events.length, { timeout: 20000 })
      .toBeGreaterThan(0)

    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await page.waitForTimeout(SETTLE_MS)
    traffic.requests.length = 0
    traffic.events.length = 0

    await page.locator('a[href="/settings/about"]').first().click()
    await page.keyboard.press('PageDown')
    await page.reload()
    await page.locator('a[href="/settings/privacy"]').first().click()
    await expect(page.getByTestId('usage-data-toggle')).toHaveAttribute(
      'aria-checked',
      'false',
    )
    await expect(page.getByTestId('device-usage-data-toggle')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await page.waitForTimeout(SETTLE_MS)

    expect(traffic.requests).toEqual([])
    expect(traffic.events).toEqual([])
  })

  test('an error reported while the switch was off is never sent once it is turned on', async ({
    page,
  }) => {
    await setUsageData(page, false)
    const traffic = await interceptPostHog(page)
    // This browser said yes; with the switch off, PostHog never loads.
    await page.goto('/settings/about')
    await page.evaluate(
      (key) => localStorage.setItem(key, 'accepted'),
      USAGE_DATA_ANSWER_KEY,
    )
    await page.goto('/settings/privacy')
    const toggle = page.getByTestId('usage-data-toggle')
    await expect(toggle).toHaveAttribute('aria-checked', 'false')

    // Reported (error-handler.ts) before PostHog's code ever loaded.
    await page.evaluate((text) => {
      setTimeout(() => {
        throw new Error(text)
      })
    }, ERROR_WHILE_OFF)
    await page.waitForTimeout(500)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await expect
      .poll(() => traffic.events.map(({ event }) => event), { timeout: 20000 })
      .toContain('app_started')
    await page.waitForTimeout(SETTLE_MS)
    expect(JSON.stringify(traffic.events)).not.toContain(ERROR_WHILE_OFF)
  })

  test('a projection screen never asks and sends nothing', async ({ page }) => {
    await setUsageData(page, true)
    const traffic = await interceptPostHog(page)
    await forgetAnswer(page)
    await expect(prompt(page)).toBeVisible()
    await page.goto('/screen/1')
    await page.waitForTimeout(SETTLE_MS)
    await expect(prompt(page)).toHaveCount(0)
    expect(traffic.requests).toEqual([])
  })

  for (const [lang, title, toggleLabel, deviceLabel] of [
    [
      'en',
      'Privacy policy',
      'Allow anonymous usage data',
      'Share usage data from this device',
    ],
    [
      'ro',
      'Politica de confidențialitate',
      'Permite date anonime de utilizare',
      'Trimite date de utilizare de pe acest dispozitiv',
    ],
  ] as const) {
    test(`the privacy page renders in ${lang}`, async ({ page }) => {
      await setAppLanguage(page, lang)
      await interceptPostHog(page)
      await page.goto('/settings/privacy')

      await expect(page.getByRole('heading', { name: title })).toBeVisible()
      await expect(page.getByText(toggleLabel, { exact: true })).toBeVisible()
      await expect(page.getByText(deviceLabel, { exact: true })).toBeVisible()
      const events = page.getByTestId('privacy-clientEvents')
      for (const name of Object.keys(CLIENT_EVENTS)) {
        await expect(events.getByText(name, { exact: true })).toBeVisible()
      }
      const shellEvents = page.getByTestId('privacy-shellEvents')
      for (const name of Object.keys(SHELL_EVENTS)) {
        await expect(shellEvents.getByText(name, { exact: true })).toBeVisible()
      }
    })
  }
})
