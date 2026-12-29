import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { setMixingPane } from './helpers/mixing-panes'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The stream's mix, the virtual mixer in Mixer (CH-299), on the practice
 * mixer and the real audio process: opened from Settings › Livestream ›
 * Source, its strips and Master, a fader moved with the keyboard logged as
 * "Virtual mixer · Kick" in Changes, an effect added from its dialog, the on-air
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

    // It says who hears it, so nobody takes it for the hall's: OBS plays nothing here.
    await expect(page.getByTestId('mixer-heard')).toHaveText(
      'On, not on the stream',
    )
  })

  test('a fader moved with the keyboard is one change, named "Virtual mixer · Kick" in Changes', async ({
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
    await setMixingPane(page, 'changes', true)
    const row = page
      .locator('li[data-testid^="mixing-change-"]')
      .filter({ hasText: 'Virtual mixer · Kick' })
      .first()
    await expect(row).toContainText('Fader', { timeout: 15_000 })
    await expect(row).toContainText(/\d → .*\d dB/)
  })

  test('Undo right after a fader moved takes that one back, not the one before, on a slow connection too', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'en')
    const faders = async () =>
      (await config(request)).channels.map(({ strip }) => strip.faderDb)
    const [kick, voice] = (await faders()) as [number, number]
    await page.goto('/mixing?view=mixer&mixer=virtual')
    const undo = page.getByTestId('mixing-undo')
    await page.getByTestId('broadcast-strip-0-fader').press('ArrowDown')
    await expect(undo).toHaveAccessibleName(/^Undo Virtual mixer · Kick/)
    await expect.poll(faders).toEqual([kick - 1, voice])

    await page.route('**/api/mixing/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700))
      await route.continue()
    })
    await page.getByTestId('broadcast-strip-1-fader').press('ArrowDown')
    await undo.click()
    await expect
      .poll(async () => {
        const res = await request.get('/api/mixing/changes?limit=1')
        return (await res.json()).data.changes[0].source
      })
      .toBe('undo')
    expect(await faders()).toEqual([kick - 1, voice])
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
    await setMixingPane(page, 'changes', true)
    const undo = page.getByTestId('mixing-undo')
    const redo = page.getByTestId('mixing-redo')
    await expect(undo).toHaveAccessibleName(
      /^Undo Virtual mixer · Setup \([^()]+\)$/,
    )
    const row = page.locator('li[data-testid^="mixing-change-"]').first()
    await expect(row).toContainText(/Setup\s*changed/)
    await undo.click()
    await expect(redo).toHaveAccessibleName(
      /^Redo Virtual mixer · Setup \([^()]+\)$/,
    )
    await setAppLanguage(page, 'ro')
    await page.reload()
    await expect(redo).toHaveAccessibleName(
      /^Refă Mixer virtual · Configurație \([^()]+\)$/,
    )
    await redo.click()
    await expect(undo).toHaveAccessibleName(
      /^Anulează Mixer virtual · Configurație \([^()]+\)$/,
    )
  })

  test('Listen has it by its name, its parts folded away, and what plays is called the same', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?mixer=virtual')
    await page.getByTestId('mixing-open-listen').click()
    const modal = page.getByTestId('monitor-modal')
    const playing = modal.getByTestId('monitor-now-label')
    const whole = modal.getByTestId('monitor-mix-broadcast')
    await expect(whole).toContainText('Virtual mixer')
    await expect(whole).toContainText('not on the stream now')
    await whole.getByRole('button').click()
    await expect(playing).toHaveText('Virtual mixer')

    const kick = modal.getByRole('button', { name: /Kick/ })
    await expect(kick).toBeHidden()
    await modal.getByTestId('monitor-virtual-parts').click()
    await kick.click()
    await expect(playing).toHaveText('Kick')
    await modal.getByTestId('monitor-stop').click()
    await expect(playing).toHaveCount(0)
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
      'broadcast-profile-menu',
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
