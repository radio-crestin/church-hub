import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Mixing › Rooms › Ring-out on the practice mixer (CH-298): Lead Vox (ch 13)
 * rung out into its wedge (bus 1, Mon Vox) by raising the wedge's fader up to
 * +6 dB, behind a warning. The run is followed live (the mic's spectrum, the
 * gain against its limit), ends with a notch near 2.5 kHz and the fader at
 * most +6, and Undo puts the fader back at 0. Escape stops a run at once.
 * In light and dark, and on a phone in Romanian with 44px targets.
 */

test.describe.configure({ mode: 'serial' })
test.setTimeout(180_000)

const FADER = '/bus/01/mix/fader'

interface RingOut {
  ringOutId: string
  state: string
  notches?: { hz: number }[]
}

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function fader(request: APIRequestContext) {
  const [value] = await tool<{ value: number }[]>(
    request,
    'osc_get_parameter',
    { address: [FADER] },
  )
  return value?.value
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
}

async function openRingout(page: Page, roomId: string) {
  await page.goto('/mixing?view=rooms')
  await page.getByTestId(`room-list-${roomId}`).click()
  await page.getByTestId('room-tab-ringout').click()
  const tab = page.getByTestId('room-ringout')
  await expect(tab).toBeVisible()
  return tab
}

/** Lead Vox into Mon Vox, the wedge's fader up to +6 dB; the safety stop above the practice singer's peaks. */
async function chooseLeadVoxIntoWedge(tab: Locator) {
  await expect(tab.getByTestId('room-ringout-start')).toBeEnabled()
  await tab.getByTestId('room-ringout-mic').selectOption('13')
  await tab.getByTestId('room-ringout-into').selectOption('1')
  await tab.getByTestId('room-ringout-raise-output').click()
  await tab.getByTestId('room-ringout-max').selectOption('6')
  await tab.getByTestId('room-ringout-more').locator('summary').click()
  await tab.getByTestId('room-ringout-safety').selectOption('-3')
}

async function startRun(page: Page, tab: Locator) {
  await tab.getByTestId('room-ringout-start').click()
  const confirm = page.getByTestId('room-ringout-confirm')
  await expect(confirm).toContainText('hearing protection')
  await expect(confirm).toContainText('Bus 1 · Mon Vox')
  await confirm.getByRole('button', { name: 'Ring out' }).click()
  await expect(tab.getByTestId('room-ringout-live')).toBeVisible()
}

const octaves = (a: number, b: number) => Math.abs(Math.log2(a / b))

test.describe('Mixing: ring-out tab', () => {
  let roomId: string

  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    const rooms = await tool<{ id: string; active: boolean }[]>(
      request,
      'room_list',
    )
    roomId = rooms.find((room) => room.active)!.id
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/ringout_stop', { data: {} })
    for (const run of await tool<RingOut[]>(request, 'ringout_list', {
      roomId,
    })) {
      if (run.state === 'done' || run.state === 'interrupted') {
        await request.post('/api/mixing/tools/ringout_undo', {
          data: { ringOutId: run.ringOutId, force: true },
        })
      }
    }
    await request.post('/api/mixing/disconnect')
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`rings out Lead Vox into its wedge, then Undo puts it back (${theme})`, async ({
      page,
      request,
    }, info) => {
      await setTheme(page, theme)
      await setAppLanguage(page, 'en')
      await page.setViewportSize({ width: 1440, height: 900 })
      const tab = await openRingout(page, roomId)
      await page.screenshot({ path: info.outputPath(`setup-${theme}.png`) })
      await chooseLeadVoxIntoWedge(tab)
      await startRun(page, tab)

      // Followed live: the mic's spectrum under the notches, the fader against its limit.
      const live = tab.getByTestId('room-ringout-live')
      await expect(live.getByTestId('room-ringout-rta')).toBeVisible()
      await expect(live.getByTestId('room-ringout-gain')).toContainText(
        "The mix's fader",
      )
      await expect(live.getByTestId('room-ringout-gain')).toContainText(
        'Limit +6 dB',
      )
      await expect(page.getByTestId('room-ringout-start')).toBeDisabled()
      await expect
        .poll(() => fader(request), { timeout: 15_000 })
        .toBeGreaterThan(0)
      await live.scrollIntoViewIfNeeded()
      await page.screenshot({ path: info.outputPath(`running-${theme}.png`) })

      // The practice singer keeps singing, so how far it climbs varies: it ends, with 2.5 kHz notched.
      const outcome = tab.getByTestId('room-ringout-outcome')
      await expect(outcome).toBeVisible({ timeout: 90_000 })
      const [run] = await tool<RingOut[]>(request, 'ringout_list', { roomId })
      expect(run?.state).toBe('done')
      const notch = run!.notches!.find((n) => octaves(n.hz, 2500) < 1 / 6)
      expect(notch).toBeDefined()
      await expect(outcome.getByTestId('room-ringout-notches')).toContainText(
        `${new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(notch!.hz / 1000)} kHz`,
      )
      await expect(
        outcome.getByTestId('room-ringout-event-ring').first(),
      ).toContainText('Rang at')
      expect(await fader(request)).toBeLessThanOrEqual(6)
      await expect(
        tab.getByTestId(`room-ringout-run-${run!.ringOutId}`),
      ).toContainText('Done')
      await outcome.scrollIntoViewIfNeeded()
      await outcome.screenshot({
        path: info.outputPath(`outcome-${theme}.png`),
      })
      await page.screenshot({
        path: info.outputPath(`ended-${theme}.png`),
        fullPage: true,
      })

      await outcome.getByTestId('room-ringout-undo').click()
      await expect(outcome.getByTestId('room-ringout-undone')).toBeVisible()
      await expect(
        outcome.getByTestId('room-ringout-undo-result'),
      ).toContainText('Put back')
      expect(await fader(request)).toBe(0)
      await expect(
        tab.getByTestId(`room-ringout-run-${run!.ringOutId}`),
      ).toContainText('Undone')
      // Its console, as a grey tag like the changes'.
      await expect(
        tab
          .getByTestId(`room-ringout-run-${run!.ringOutId}`)
          .getByTestId('mixer-tag'),
      ).toHaveAttribute('data-mixer', 'console')
    })
  }

  test('Escape stops a run at once and the fader goes back', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize({ width: 1440, height: 900 })
    const tab = await openRingout(page, roomId)
    await chooseLeadVoxIntoWedge(tab)
    await startRun(page, tab)
    await expect
      .poll(() => fader(request), { timeout: 15_000 })
      .toBeGreaterThan(0)
    await page.keyboard.press('Escape')
    const outcome = tab.getByTestId('room-ringout-outcome')
    await expect(outcome.getByTestId('room-ringout-outcome-reason')).toHaveText(
      'Stopped. The gain went back to where it started.',
    )
    expect(await fader(request)).toBe(0)
    await outcome.getByTestId('room-ringout-undo').click()
    await expect(outcome.getByTestId('room-ringout-undone')).toBeVisible()
    expect(await fader(request)).toBe(0)
  })

  test('on a phone in Romanian: 44px targets, no sideways scroll', async ({
    page,
  }, info) => {
    await setAppLanguage(page, 'ro')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=rooms')
    await page.getByTestId(`room-list-${roomId}`).click()
    const tabButton = page.getByTestId('room-tab-ringout')
    await expect(tabButton).toHaveText('Oprește microfonia')
    await tabButton.click()
    const tab = page.getByTestId('room-ringout')
    await expect(tab.getByTestId('room-ringout-start')).toHaveText(
      'Elimină microfonia',
    )
    await expect(tab.getByTestId('room-ringout-history')).toContainText(
      'Anulată',
    )
    await tab.getByTestId('room-ringout-more').locator('summary').click()
    for (const target of [
      ...(await tab.locator('button:visible, select:visible').all()),
      tab.getByTestId('room-ringout-more').locator('summary'),
    ]) {
      const box = await target.boundingBox()
      expect(
        box!.height,
        (await target.textContent()) ?? '',
      ).toBeGreaterThanOrEqual(44)
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    expect(await tab.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
    await page.screenshot({
      path: info.outputPath('phone-ro.png'),
      fullPage: true,
    })
    await tab.getByTestId('room-ringout-history').scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath('phone-ro-history.png') })
  })
})
