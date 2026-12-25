import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { label } from './helpers/background-media'
import { fakeDesktopShell } from './helpers/fake-desktop-shell'

/**
 * Settings → Screens (CH-385): a screen's theme comes first, with the button
 * that edits it beside it; then what it shows when nothing is live (the clock,
 * or a closed window), all in view on a laptop and on a phone. What a church
 * sets once waits under "More options", and every setting still saves. Each
 * test makes its own screens.
 */

const VIEWPORTS = {
  laptop: { width: 1280, height: 720 },
  phone: { width: 390, height: 844 },
}
const TIME_TEXT = /^\d{1,2}:\d{2}(:\d{2})?$/

interface ScreenRecord {
  id: number
  name: string
  type: string
  templateId: number
  contentConfigs: { empty: { clockEnabled?: boolean } }
  [setting: string]: unknown
}

async function data<T>(
  request: APIRequestContext,
  path: string,
  body?: object,
) {
  const response = await (body
    ? request.post(path, { data: body })
    : request.get(path))
  expect(response.ok(), path).toBeTruthy()
  return (await response.json()).data as T
}

const readScreen = (request: APIRequestContext, id: number) =>
  data<ScreenRecord>(request, `/api/screens/${id}`)

async function openCard(page: Page, id: number): Promise<Locator> {
  await page.goto(`/settings/screens?screen=${id}`)
  const card = page.locator(
    `[data-testid="screen-card"][data-screen-id="${id}"]`,
  )
  await expect(card).toBeVisible({ timeout: 10000 })
  return card
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  return box!
}

/** Where the page's visible area ends: above the phone's tab bar, if any. */
async function visibleBottom(page: Page) {
  const tabBar = page.getByTestId('mobile-tab-bar')
  if (!(await tabBar.isVisible())) return page.viewportSize()!.height
  return (await boxOf(tabBar)).y
}

test.describe("Settings › Screens puts the screen's theme first", () => {
  const screens: number[] = []
  const themes: number[] = []
  let screen: ScreenRecord

  async function createScreen(request: APIRequestContext, name: string) {
    const created = await data<ScreenRecord>(request, '/api/screens', {
      name: `${name} ${Date.now()}`,
      type: 'primary',
    })
    screens.push(created.id)
    return created
  }

  async function createTheme(request: APIRequestContext, name: string) {
    const created = await data<{ id: number; name: string }>(
      request,
      '/api/slide-templates',
      { name: `${name} ${Date.now()}`, fromId: screen.templateId },
    )
    themes.push(created.id)
    return created
  }

  const useTheme = (
    request: APIRequestContext,
    { id, name, type }: ScreenRecord,
    templateId: number,
  ) => data(request, '/api/screens', { id, name, type, templateId })

  test.beforeEach(async ({ request }) => {
    screen = await createScreen(request, 'E2E Theme first')
  })

  test.afterEach(async ({ request }) => {
    for (const id of screens.splice(0)) {
      await request.delete(`/api/screens/${id}`)
    }
    for (const id of themes.splice(0)) {
      await request.delete(`/api/slide-templates/${id}`)
    }
  })

  for (const [device, viewport] of Object.entries(VIEWPORTS)) {
    test(`on a ${device}: the theme, its button beside it, then the two switches, all in view`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      const card = await openCard(page, screen.id)
      const picker = card.getByTestId('screen-theme-picker')
      const edit = card.getByRole('button', {
        name: label('settings', 'sections.screens.actions.edit'),
      })
      const clock = card.getByTestId('screen-idle-clock')
      const close = card.getByTestId('screen-close-on-escape')
      await expect(picker.getByTestId('screen-theme-picker-value')).toHaveText(
        /\S/,
      )
      // Drawn as it looks.
      await expect(picker.getByTestId('template-thumbnail')).toHaveText(/\S/)

      const pickerBox = await boxOf(picker)
      const editBox = await boxOf(edit)
      // Beside it: to its right, a small gap away, on the same line.
      expect(editBox.x).toBeGreaterThanOrEqual(pickerBox.x + pickerBox.width)
      expect(editBox.x - pickerBox.x - pickerBox.width).toBeLessThan(24)
      expect(editBox.y).toBeGreaterThanOrEqual(pickerBox.y)
      expect(editBox.y + editBox.height).toBeLessThanOrEqual(
        pickerBox.y + pickerBox.height,
      )

      // Nothing to act on comes before the theme, and nothing is out of view.
      await expect(card.getByRole('button').first()).toHaveAttribute(
        'data-testid',
        'screen-theme-picker',
      )
      const bottom = await visibleBottom(page)
      for (const control of [picker, edit, clock, close]) {
        const box = await boxOf(control)
        expect(box.y + box.height).toBeLessThanOrEqual(bottom)
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
      }
      expect((await boxOf(clock)).y).toBeGreaterThan(
        pickerBox.y + pickerBox.height,
      )
      // Only the chosen screen's tab names it: it is in view too.
      await expect(page.getByRole('tab', { name: screen.name })).toBeInViewport(
        { ratio: 1 },
      )
    })
  }

  test('the clock and "close" switches save, and the clock shows on the projector', async ({
    page,
    request,
  }) => {
    const card = await openCard(page, screen.id)
    const close = card.getByTestId('screen-close-on-escape')
    const closes = async () =>
      (await readScreen(request, screen.id)).closeOnEscape
    const initially = await closes()
    for (const expected of [!initially, initially]) {
      await close.click()
      await expect.poll(closes).toBe(expected)
      await expect(close).toHaveAttribute('aria-checked', String(expected))
    }

    // The clock on the empty slide saves and shows on the projector (T-159).
    await request.post('/api/presentation/clear-temporary')
    const projector = await page.context().newPage()
    await projector.goto(`/screen/${screen.id}`)
    const time = projector.getByText(TIME_TEXT).filter({ visible: true })
    const clock = card.getByTestId('screen-idle-clock')
    const clockOn = async () =>
      !!(await readScreen(request, screen.id)).contentConfigs.empty.clockEnabled
    const clockInitially = await clockOn()
    for (const expected of [!clockInitially, clockInitially]) {
      await clock.click()
      await expect.poll(clockOn).toBe(expected)
      await expect(time).toHaveCount(expected ? 1 : 0, { timeout: 10000 })
    }
    await projector.close()
  })

  test('the rest waits under "More options", where each switch saves', async ({
    page,
    request,
  }) => {
    const card = await openCard(page, screen.id)
    const switches = {
      'screen-open-on-startup': 'openOnStartup',
      'screen-show-chords': 'showChords',
      'screen-follows-presentation': 'followsPresentation',
      'screen-fullscreen': 'isFullscreen',
      'screen-always-on-top': 'alwaysOnTop',
    }
    const preview = card.getByTestId('screen-preview-screen')
    for (const testId of Object.keys(switches)) {
      await expect(card.getByTestId(testId)).toBeHidden()
    }
    await expect(preview).toBeHidden()

    await card
      .getByText(label('settings', 'sections.screens.groups.more'))
      .click()
    await expect(preview).toBeVisible()
    for (const [testId, setting] of Object.entries(switches)) {
      const toggle = card.getByTestId(testId)
      const expected = !(await readScreen(request, screen.id))[setting]
      await toggle.click()
      await expect
        .poll(
          async () => (await readScreen(request, screen.id))[setting],
          setting,
        )
        .toBe(expected)
      await expect(toggle).toHaveAttribute('aria-checked', String(expected))
    }
  })

  test('in the desktop app, the monitor is on the card and saves', async ({
    page,
    request,
  }) => {
    const monitor = (name: string, x: number) => {
      const area = {
        position: { x, y: 0 },
        size: { width: 1920, height: 1080 },
      }
      return { name, ...area, workArea: area, scaleFactor: 1 }
    }
    await fakeDesktopShell(page, {
      answers: {
        'plugin:window|available_monitors': [
          monitor('DP-1', 0),
          monitor('HDMI-1', 1920),
        ],
      },
    })
    const card = await openCard(page, screen.id)
    const picker = card.getByTestId('screen-monitor-picker')
    await expect(picker).toBeInViewport({ ratio: 1 })
    await picker.click()
    await page
      .getByTestId('screen-monitor-picker-option')
      .filter({ hasText: 'HDMI-1' })
      .click()
    await expect
      .poll(async () => (await readScreen(request, screen.id)).monitorNames)
      .toEqual(['HDMI-1'])
    await expect(picker).toContainText('HDMI-1')
  })

  test('a theme other screens use says so, on the page and in the editor, until they leave it', async ({
    page,
    request,
  }) => {
    const other = await createScreen(request, 'E2E Balcony')
    const shared = await createTheme(request, 'E2E Shared theme')
    const own = await createTheme(request, 'E2E Own theme')
    await useTheme(request, screen, shared.id)
    await useTheme(request, other, shared.id)

    const card = await openCard(page, screen.id)
    const reach = card.getByTestId('screen-theme-reach')
    await expect(reach).toContainText(other.name)
    await expect(reach).not.toContainText(screen.name)

    await card.getByTestId('screen-edit-theme').click()
    const notice = page.getByTestId('shared-theme-notice')
    await expect(notice).toContainText(other.name)
    await expect(notice).not.toContainText(screen.name)
    await page.getByTestId('screen-editor-close').click()

    // The other screen takes a theme of its own, from this same page.
    await page.getByRole('tab', { name: other.name }).click()
    const otherCard = page.locator(
      `[data-testid="screen-card"][data-screen-id="${other.id}"]`,
    )
    await otherCard.getByTestId('screen-theme-picker').click()
    await page
      .getByTestId('screen-theme-picker-dialog')
      .getByTestId(`template-choice-${own.id}`)
      .click()
    await expect(otherCard.getByTestId('screen-theme-picker-value')).toHaveText(
      own.name,
    )
    await expect(otherCard.getByTestId('screen-theme-reach')).toHaveCount(0)

    await page.getByRole('tab', { name: screen.name }).click()
    await expect(card.getByTestId('screen-theme-picker-value')).toHaveText(
      shared.name,
    )
    await expect(reach).toHaveCount(0)
    await card.getByTestId('screen-edit-theme').click()
    await expect(page.getByTestId('screen-editor-save')).toBeVisible()
    await expect(notice).toHaveCount(0)
  })

  test('the theme list and the editor draw a slide once it comes into view, and the list its others while idle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 360 })
    const card = await openCard(page, screen.id)
    await card.getByTestId('screen-theme-picker').click()
    const themesDrawn = page
      .getByTestId('screen-theme-picker-dialog')
      .getByTestId('template-thumbnail')
    await expect(themesDrawn.first()).toHaveText(/\S/)
    await expect(themesDrawn.last()).toHaveText('')
    await themesDrawn.last().scrollIntoViewIfNeeded()
    await expect(themesDrawn.last()).toHaveText(/\S/)
    // Those skipped over follow while the app is idle, so that scrolling back
    // to them never waits for a whole row to be drawn.
    for (const theme of await themesDrawn.all())
      await expect(theme).toHaveText(/\S/)
    await page.keyboard.press('Escape')

    await card.getByTestId('screen-edit-theme').click()
    const slides = page
      .getByTestId('slide-type-strip')
      .getByRole('button')
      .locator('.bg-black')
    await expect(slides.first()).toHaveText(/\S/)
    // Drawn in order: were they all, the one skipped over would be too.
    await slides.nth(6).scrollIntoViewIfNeeded()
    await expect(slides.nth(6)).toHaveText(/\S/)
    await expect(slides.nth(4)).toHaveText('')
    await slides.nth(4).scrollIntoViewIfNeeded()
    await expect(slides.nth(4)).toHaveText(/\S/)
  })
})
