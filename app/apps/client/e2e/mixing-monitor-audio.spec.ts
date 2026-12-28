import { type APIRequestContext, expect, test } from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Monitor audio, open over the Mixer page, on the practice mixer, heard
 * through its own sound card: a mix not on USB is routed there after its
 * plan is shown, heard live on this device (decoded and played through the
 * jitter buffer, its level and delay shown), stopped, and released. On a
 * phone every control is a 44px target.
 */

test.describe.configure({ mode: 'serial' })

const tool = (
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
) => request.post(`/api/mixing/tools/${name}`, { data: input })

async function streams(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/monitor')).json()).data
    .streams as { mixKey: string; listeners: number }[]
}

test.describe('Mixing: the Monitor audio page', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    await tool(request, 'osc_set_parameter', {
      params: ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
      })),
    })
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    await request.post('/api/mixing/disconnect')
  })

  test('routes Main L/R after showing the plan, plays it, stops and releases it', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/monitor')
    const main = page.getByTestId('monitor-mix-main')
    await expect(main).toContainText('Main L/R')
    await expect(main).toContainText('Not on USB')
    await expect(page.getByTestId('monitor-listen-main')).toHaveCount(0)
    const status = page.getByTestId('monitor-now-status')
    await expect(status).toContainText('Route one to USB below')

    await page.getByTestId('monitor-route-main').click()
    const plan = page.getByTestId('monitor-plan-main')
    await expect(plan).toContainText('What changes on the console')
    await expect(plan).toContainText('Card 25-32 carries XLR outputs 9-16')
    await page.getByTestId('monitor-apply-main').click()
    await expect(main).toContainText('USB 31-32')
    await expect(status).toHaveText('Pick a mix below to hear it here.')
    await expect(plan).toHaveCount(0)

    const listen = page.getByTestId('monitor-listen-main')
    await expect(listen).toHaveAccessibleName('Hear Main L/R on this device')
    await listen.click()
    await expect(page.getByTestId('monitor-now-label')).toHaveText('Main L/R')
    await expect(listen).toHaveAttribute('aria-pressed', 'true')
    // The player reports its jitter buffer: decoded packets are playing.
    await expect(page.getByTestId('monitor-stats')).toContainText(
      /Delay \d+ ms/,
    )
    await expect(page.getByTestId('monitor-level')).toBeVisible()
    await expect(main).toContainText('1 listening')
    expect(await streams(request)).toEqual([{ mixKey: 'main', listeners: 1 }])

    await page.getByTestId('monitor-stop').click()
    await expect(status).toHaveText('Pick a mix below to hear it here.')
    await expect.poll(() => streams(request)).toEqual([])

    await page.getByTestId('monitor-release-main').click()
    await expect(main).toContainText('Not on USB')
  })

  test('opens over the Mixer from its More menu, and closes with the X, Escape, Back or a click outside', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=console')
    const opener = page.getByTestId('mixing-actions-menu')
    const modal = page.getByRole('dialog', { name: 'Monitor audio' })
    const closings = {
      'the X': () => modal.getByRole('button', { name: 'Close' }).click(),
      Escape: () => page.keyboard.press('Escape'),
      Back: () => page.goBack(),
      'a click outside': () => page.mouse.click(5, 5),
    }
    for (const [name, close] of Object.entries(closings)) {
      await test.step(name, async () => {
        // By keyboard: only then does the menu give the focus back to its button.
        await opener.press('Enter')
        const item = page.getByTestId('mixing-open-monitor')
        await expect(item).toBeVisible()
        await expect(async () => {
          await page.keyboard.press('ArrowDown')
          await expect(item).toBeFocused({ timeout: 100 })
        }).toPass({ intervals: [0] })
        await page.keyboard.press('Enter')
        await expect(modal.getByTestId('monitor-mix-main')).toBeVisible()
        await expect(page).toHaveURL(/view=console&monitor=true/)
        await close()
        await expect(modal).toHaveCount(0)
        await expect(page).toHaveURL(/\/mixing\?view=console$/)
        await expect(opener).toBeFocused()
      })
    }

    await selectAction(page, 'mixing-actions-menu', 'mixing-open-monitor')
    await expect(modal).toBeVisible()
  })

  test('a refusal is seen over the modal, not behind it', async ({ page }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/monitor')
    await page.route('**/api/mixing/tools/monitor_routing_plan', (route) =>
      route.fulfill({ status: 500, json: { error: 'failed' } }),
    )
    await page.getByTestId('monitor-route-bus-1').click()
    const toasts = page.locator('[popover]:popover-open')
    await expect(toasts.locator('.bg-danger-fill')).toBeVisible()
  })

  test('on a phone every control is a 44px target', async ({
    page,
    request,
  }) => {
    await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
    await page.setViewportSize({ width: 390, height: 844 })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/monitor')
    await page.getByTestId('monitor-listen-main').click()
    await expect(page.getByTestId('monitor-volume')).toBeVisible()
    for (const id of [
      'monitor-listen-main',
      'monitor-release-main',
      'monitor-stop',
      'monitor-volume',
      'monitor-clip',
      'monitor-route-bus-1',
    ]) {
      const box = await page.getByTestId(id).boundingBox()
      expect(box?.height, id).toBeGreaterThanOrEqual(44)
    }
    // A sheet across the bottom, its top still on the screen; what plays stays in it, however far the mixes scroll.
    const sheet = await page.getByTestId('monitor-modal').boundingBox()
    expect(sheet).toMatchObject({ x: 0, width: 390 })
    expect((sheet?.y ?? 0) + (sheet?.height ?? 0)).toBeCloseTo(844, 0)
    expect(sheet?.y).toBeGreaterThan(44)
    await page
      .locator('[data-testid^="monitor-mix-"]')
      .last()
      .scrollIntoViewIfNeeded()
    await expect(page.getByTestId('monitor-stop')).toBeInViewport({ ratio: 1 })

    // Held sideways, the mixes are still in reach while one plays.
    await page.setViewportSize({ width: 667, height: 375 })
    await page.getByTestId('monitor-route-bus-1').click()
    await expect(page.getByTestId('monitor-plan-bus-1')).toBeVisible()
    await page.getByTestId('monitor-listen-main').click()
    await expect(page.getByTestId('monitor-stop')).toHaveCount(0)
  })

  test('with no mix on USB, whoever may only look is told whom to ask', async ({
    browser,
    request,
    baseURL,
  }) => {
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    const userId = await createUser(request, ['mixing.view'])
    const token = await loginToken(baseURL as string, userId)
    const context = await browser.newContext({
      locale: 'en-US',
      storageState: { cookies: [], origins: [] },
    })
    await context.addCookies([
      { name: 'user_auth', value: token, url: baseURL as string },
    ])
    const page = await context.newPage()
    await page.goto('/mixing/monitor')
    await expect(page.getByTestId('monitor-now-status')).toContainText(
      'Ask the sound team to route one to USB',
    )
    await context.close()
    await request.delete(`/api/users/${userId}`)
  })

  test('Settings › About credits Opus and arrayref, with their licences word for word, and the GPLv3 audio process', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/about')
    const credit = page.getByTestId('credits-opus')
    await expect(credit).toContainText('Opus')
    await expect(credit).toContainText('BSD 3-clause')
    await credit.getByText('License text', { exact: true }).click()
    await expect(credit.locator('pre').first()).toContainText(
      'Copyright 2001-2011 Xiph.Org, Skype Limited, Octasic,',
    )
    // The encoder's arrayref (BSD 2-clause) is credited beside it, its notice word for word too.
    await expect(page.getByTestId('credits-arrayref')).toContainText(
      'BSD 2-clause',
    )
    await credit.getByText('arrayref license text').click()
    await expect(credit.locator('pre').nth(1)).toContainText(
      'Copyright (c) 2015 David Roundy',
    )
    // Every credit's own link carries its words (a <source> tag in Trans rendered them empty).
    for (const [id, name] of [
      ['credits-bible-topics', 'OpenBible.info topical Bible'],
      ['credits-ffmpeg', 'FFmpeg'],
      ['credits-opus', 'Opus'],
      ['credits-arrayref', 'arrayref'],
    ] as const) {
      await expect(
        page.getByTestId(id).getByRole('link', { name, exact: true }),
      ).toBeVisible()
    }
    // The audio process is GPLv3, as the ASIO SDK it is built with on Windows asks (CH-313).
    const audio = page.getByTestId('credits-audio-process')
    await expect(audio).toContainText('GNU GPL v3')
    await expect(audio).toContainText('ASIO')
    await expect(
      audio.getByRole('link', { name: 'source code' }),
    ).toHaveAttribute(
      'href',
      /github\.com\/radio-crestin\/church-hub\/tree\/main\/app\/tauri\/crates/,
    )
  })
})
