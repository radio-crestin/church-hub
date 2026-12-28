import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixingView } from './helpers/open-mixing-view'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The broadcast mix's desk in Mixing › Stream (CH-299), on the practice
 * mixer and the real audio process: opened from Settings › Livestream ›
 * Source, its strips and Master, a fader moved with the keyboard logged as
 * "Broadcast · Kick" in Changes, an effect added from its dialog and from the
 * effects Browser beside the desk, the on-air
 * leg ringed in the projector's red in both themes, and 44px targets on a
 * phone.
 */

test.describe.configure({ mode: 'serial' })

interface Channel {
  name: string
  source: number
  follow: string
  strip: { faderDb: number }
  inserts: { id: string; effect: string }[]
}

interface Config {
  targetLufs: number
  channels: Channel[]
  profiles: unknown[]
  rules: unknown
  output: { target: string }
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const config = (request: APIRequestContext) =>
  tool<{ config: Config }>(request, 'broadcast_get').then((r) => r.config)

/** Kick on USB 1 follows the console; Voice on USB 9 is always on the air. */
function bandSetup(base: Config): Config {
  const channel = (name: string, source: number, follow: string) =>
    ({ name, source, follow, inserts: [] }) as unknown as Channel
  return {
    ...base,
    channels: [channel('Kick', 1, 'console'), channel('Voice', 9, 'alwaysOn')],
    profiles: [],
    rules: { scenes: {}, modes: {} },
    output: { ...base.output, target: 'none' },
  }
}

/** Shows the app in `theme`, whatever the test database has saved. */
async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
}

async function setUp(request: APIRequestContext) {
  const res = await connectFreshPracticeMixer(request)
  expect(res.ok(), await res.text()).toBe(true)
  await tool(request, 'broadcast_apply', {
    config: bandSetup(await config(request)),
    label: 'Band setup',
  })
  await tool(request, 'broadcast_enable', { enabled: true })
  await expect
    .poll(
      async () =>
        (await tool<{ running: boolean }>(request, 'broadcast_status')).running,
      { timeout: 20_000 },
    )
    .toBe(true)
}

test.describe('Mixing: the broadcast mix desk', () => {
  test.beforeAll(async ({ request }) => setUp(request))

  test.afterAll(async ({ request }) => {
    await tool(request, 'broadcast_enable', { enabled: false })
  })

  test('Settings › Livestream › Source opens the desk, with its strips and Master', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'en')
    await page.goto('/settings/livestream/source')
    await page.getByTestId('livestream-broadcast-mix-link').click()
    await expect(page).toHaveURL(/mixer=virtual/)
    const view = page.getByTestId('broadcast-view')
    await expect(view).toBeVisible()
    await expect(view.getByTestId('broadcast-strip-0')).toContainText('Kick')
    await expect(view.getByTestId('broadcast-strip-0')).toContainText('USB 1')
    await expect(view.getByTestId('broadcast-strip-1')).toContainText('Voice')
    await expect(view.getByTestId('broadcast-follow-1')).toHaveAttribute(
      'data-follow',
      'alwaysOn',
    )
    await expect(view.getByTestId('broadcast-master')).toContainText('Master')
    await expect(view.getByTestId('broadcast-loudness')).toBeVisible()
    // Its meters stream: the canvases are there for the channels and Master.
    await expect(
      view.getByTestId('mixing-meter-broadcast:ch:0:out'),
    ).toBeVisible()
    await expect(
      view.getByTestId('mixing-meter-broadcast:master'),
    ).toBeVisible()

    // Stream has it too, switched on or off, and opens it.
    await openMixingView(page, 'stream')
    const place = page.getByTestId('mixing-place-broadcast')
    await expect(place).toBeVisible()
    await expect(place.getByTestId('broadcast-enable')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(place.getByTestId('broadcast-place-state')).toContainText(
      '2 channels',
    )
  })

  test('a fader moved with the keyboard is one change, named "Broadcast · Kick" in Changes', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'en')
    const was = (await config(request)).channels[0]!.strip.faderDb
    await page.goto('/mixing?mixer=virtual')
    const fader = page.getByTestId('broadcast-strip-0-fader')
    await fader.focus()
    await page.keyboard.press('ArrowDown')
    await expect
      .poll(async () => (await config(request)).channels[0]!.strip.faderDb)
      .toBe(was - 1)

    await page.goto('/mixing')
    const row = page
      .locator('li[data-testid^="mixing-change-"]')
      .filter({ hasText: 'Broadcast · Kick' })
      .first()
    await expect(row).toContainText('Fader', { timeout: 15_000 })
    await expect(row).toContainText(/\d → .*\d dB/)
  })

  test('Undo and Redo name a change of the whole setup in words, never its JSON', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    const base = await config(request)
    // Another value than now: an earlier run may have left either.
    const targetLufs = base.targetLufs === -18 ? -16 : -18
    await tool(request, 'broadcast_apply', {
      config: { ...base, targetLufs },
      label: 'Another loudness',
    })
    await page.goto('/mixing')
    const undo = page.getByTestId('mixing-undo')
    const redo = page.getByTestId('mixing-redo')
    await expect(undo).toHaveAccessibleName(
      /^Undo Broadcast mix · Setup \([^()]+\)$/,
    )
    const row = page.locator('li[data-testid^="mixing-change-"]').first()
    await expect(row).toContainText(/Setup\s*changed/)
    await undo.click()
    await expect(redo).toHaveAccessibleName(
      /^Redo Broadcast mix · Setup \([^()]+\)$/,
    )
    await setAppLanguage(page, 'ro')
    await page.reload()
    await expect(redo).toHaveAccessibleName(
      /^Refă Mixajul transmisiunii · Configurație \([^()]+\)$/,
    )
    await redo.click()
    await expect(undo).toHaveAccessibleName(
      /^Anulează Mixajul transmisiunii · Configurație \([^()]+\)$/,
    )
  })

  test('an effect added from its dialog shows in the selected strip’s chain', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?mixer=virtual')
    await page.getByTestId('broadcast-strip-1-select').click()
    const chain = page.getByTestId('broadcast-chain')
    await expect(chain).toContainText('Voice')
    await chain.getByTestId('broadcast-insert-add').click()
    const dialog = page.getByTestId('broadcast-add-insert')
    await dialog.getByTestId('broadcast-add-search').fill('plate')
    await dialog.getByTestId('broadcast-add-plate').click()
    await expect(dialog).toBeHidden()
    await expect(chain.getByTestId('broadcast-insert-plate')).toBeVisible()
    await expect
      .poll(async () =>
        (await config(request)).channels[1]!.inserts.map((i) => i.effect),
      )
      .toEqual(['plate'])

    await chain.getByTestId('broadcast-insert-plate-bypass').click()
    await expect(chain.getByTestId('broadcast-insert-plate')).toHaveAttribute(
      'data-bypass',
      'true',
    )
  })

  test('the effects Browser beside the desk adds to the selected strip', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?mixer=virtual')
    await setMixingPane(page, 'browser', true)
    await page.getByTestId('broadcast-strip-0-select').click()
    await expect(page.getByTestId('hostfx-browser-target')).toHaveText(
      'Click to add to Kick in the broadcast mix.',
    )
    await page.getByTestId('hostfx-browser-plate').click()
    await expect(
      page.getByTestId('broadcast-chain').getByTestId('broadcast-insert-plate'),
    ).toBeVisible()
    await expect
      .poll(async () =>
        (await config(request)).channels[0]!.inserts.map((i) => i.effect),
      )
      .toEqual(['plate'])

    // Back on Stream, the Browser adds to a Host FX slot again.
    await openMixingView(page, 'stream')
    await expect(page.getByTestId('hostfx-browser-target')).not.toContainText(
      'broadcast mix',
    )
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`the on-air leg is ringed in the projector's red, in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await setAppLanguage(page, 'en')
      await setTheme(page, theme)
      await page.goto('/mixing?mixer=virtual')
      const mix = page.getByTestId('broadcast-onair-leg-mix')
      await expect(mix).toHaveAttribute('aria-checked', 'true')
      await expect(mix).toHaveClass(/ring-live/)
      await expect(page.getByTestId('broadcast-onair')).not.toContainText(
        /\bLive\b/,
      )
      const colours = await mix.evaluate((el) => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--ch-live)'
        document.body.append(probe)
        const live = getComputedStyle(probe).color
        probe.remove()
        const style = getComputedStyle(el)
        return {
          live,
          shadow: style.boxShadow,
          text: style.color,
          background: style.backgroundColor,
        }
      })
      expect(colours.shadow).toContain(colours.live)
      expect(
        contrastRatio(colours.text, colours.background),
      ).toBeGreaterThanOrEqual(4.5)
    })
  }
})

test.describe('Mixing: the broadcast mix desk on a phone', () => {
  // A touch screen: controls take their 44px targets.
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })

  test.beforeAll(async ({ request }) => setUp(request))

  test.afterAll(async ({ request }) => {
    await tool(request, 'broadcast_enable', { enabled: false })
  })

  test('every control of the desk is 44px, and the channels come first', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?mixer=virtual')
    await expect(page.getByTestId('broadcast-strip-0')).toBeVisible()
    for (const id of [
      'broadcast-strip-0-select',
      'broadcast-follow-0',
      'broadcast-strip-0-solo',
      'broadcast-onair-leg-backup',
      'broadcast-insert-add',
      'broadcast-open-output',
    ]) {
      const box = await page.getByTestId(id).boundingBox()
      expect(box?.height, id).toBeGreaterThanOrEqual(44)
    }

    // The channels come first, on screen: the desk scrolls as one row, and a tap selects one.
    await expect(page.getByTestId('broadcast-strip-0')).toBeInViewport()
    await page.getByTestId('broadcast-strip-0-select').tap()
    await expect(page.getByTestId('broadcast-chain')).toContainText('Kick')
  })
})
