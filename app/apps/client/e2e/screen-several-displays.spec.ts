import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { BUILT_IN_VIDEO, label, message } from './helpers/background-media'
import {
  emitShellEvent,
  fakeDesktopShell,
  setShellAnswer,
  shellCalls,
  shellWindows,
} from './helpers/fake-desktop-shell'

/**
 * One screen on several displays (CH-385): each monitor ticked in its Monitor
 * list gets a window, and they open and close together. A display unplugged
 * closes only its own window and is used again when it is back; with all of
 * them away the screen waits rather than cover the operator's own monitor.
 * A screen that names no monitor, or one, has one window, as always.
 */

const MONITORS = 'plugin:window|available_monitors'

function monitor(name: string, x: number) {
  const area = { position: { x, y: 0 }, size: { width: 1920, height: 1080 } }
  return { name, ...area, workArea: area, scaleFactor: 1 }
}
/** The operator's own, with the control room on it, and two on the wall. */
const OWN = monitor('DP-1', 0)
const LEFT = monitor('HDMI-1', 1920)
const RIGHT = monitor('HDMI-2', 3840)

interface ScreenRecord {
  id: number
  name: string
  type: string
  monitorNames: string[]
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

const windowLabel = (action: 'open' | 'close') =>
  label('settings', `sections.screens.window.${action}`)

/** The desktop app, with these monitors attached. */
const desktopApp = (page: Page, monitors: object[]) =>
  fakeDesktopShell(page, {
    answers: {
      [MONITORS]: monitors,
      'plugin:window|current_monitor': OWN,
      'plugin:window|primary_monitor': OWN,
    },
  })

async function openCard(page: Page, id: number): Promise<Locator> {
  await page.goto(`/settings/screens?screen=${id}`)
  const card = page.locator(
    `[data-testid="screen-card"][data-screen-id="${id}"]`,
  )
  await expect(card).toBeVisible()
  return card
}

/** The displays, by their left edge, that a screen has a window on now. */
async function displaysOf(page: Page, screenId: number): Promise<number[]> {
  const own = (await shellWindows(page)).filter((name) =>
    new RegExp(`^display-${screenId}(-\\d+)?$`).test(name),
  )
  const calls = await shellCalls(page)
  return own
    .map((name) => {
      const created = calls
        .filter(({ command }) => command.endsWith('create_webview_window'))
        .map(({ args }) => args.options as { label: string; x: number })
      return created.findLast((options) => options.label === name)!.x
    })
    .sort((a, b) => a - b)
}

test.describe('One screen on several displays', () => {
  let screen: ScreenRecord

  test.beforeEach(async ({ request }) => {
    screen = await data(request, '/api/screens', {
      name: `E2E Several displays ${Date.now()}`,
      type: 'primary',
      isActive: false,
    })
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`/api/screens/${screen.id}`)
  })

  test('each monitor ticked takes one tap; the screen opens and closes on all of them', async ({
    page,
    request,
  }) => {
    await desktopApp(page, [OWN, LEFT, RIGHT])
    const card = await openCard(page, screen.id)
    const toggle = card.getByTestId('screen-window-toggle')
    const picker = card.getByTestId('screen-monitor-picker')
    const row = (value: string) =>
      page
        .getByTestId('screen-monitor-picker-option')
        .and(page.locator(`[data-value="${value}"]`))
    const auto = row('__auto__')
    const names = async () =>
      (await readScreen(request, screen.id)).monitorNames

    await test.step('Automatic opens one window, away from the operator', async () => {
      await toggle.click()
      await expect.poll(() => displaysOf(page, screen.id)).toEqual([1920])
    })

    await test.step('ticking adds a display at once, the list staying open', async () => {
      await picker.click()
      await expect(auto).toHaveAttribute('aria-selected', 'true')
      await row('HDMI-1').click()
      await row('HDMI-2').click()
      await expect(row('HDMI-1')).toHaveAttribute('aria-selected', 'true')
      await expect(row('HDMI-2')).toHaveAttribute('aria-selected', 'true')
      await expect(auto).toHaveAttribute('aria-selected', 'false')
      await expect.poll(names).toEqual(['HDMI-1', 'HDMI-2'])
      await expect(picker).toContainText(
        message(
          'presentation',
          (language) =>
            `screens.monitor.several_${language === 'ro' ? 'few' : 'other'}`,
          () => ({ count: 2 }),
        ),
      )
      await expect.poll(() => displaysOf(page, screen.id)).toEqual([1920, 3840])
      await page.keyboard.press('Escape')
      await expect(row('HDMI-1')).toHaveCount(0)
    })

    await test.step('closing and opening act on both', async () => {
      // The button's word is what a press does: it turns a moment after the
      // windows do.
      await expect(toggle).toHaveText(windowLabel('close'))
      await toggle.click()
      await expect.poll(() => displaysOf(page, screen.id)).toEqual([])
      await expect(toggle).toHaveText(windowLabel('open'))
      await toggle.click()
      await expect.poll(() => displaysOf(page, screen.id)).toEqual([1920, 3840])
    })

    await test.step('unticking takes one away; with none ticked it is Automatic again', async () => {
      await picker.click()
      await row('HDMI-1').click()
      await expect.poll(names).toEqual(['HDMI-2'])
      await expect.poll(() => displaysOf(page, screen.id)).toEqual([3840])
      await row('HDMI-2').click()
      await expect.poll(names).toEqual([])
      await expect(auto).toHaveAttribute('aria-selected', 'true')
      await expect
        .poll(async () => (await displaysOf(page, screen.id)).length)
        .toBe(1)
    })
  })

  test('a display unplugged leaves the others alone, never covers the operator, and is used again when it is back', async ({
    page,
    request,
  }) => {
    await data(request, '/api/screens', {
      ...screen,
      isActive: true,
      openOnStartup: true,
      monitorNames: ['HDMI-1', 'HDMI-2'],
    })
    // One of the two is missing as the app starts.
    await desktopApp(page, [OWN, LEFT])
    const card = await openCard(page, screen.id)
    const status = card.getByTestId('screen-window-status')
    const now = () => displaysOf(page, screen.id)
    await expect.poll(now).toEqual([1920])

    await setShellAnswer(page, MONITORS, [OWN, LEFT, RIGHT])
    await expect.poll(now).toEqual([1920, 3840])

    await setShellAnswer(page, MONITORS, [OWN, RIGHT])
    await expect.poll(now).toEqual([3840])

    // It blinks: gone when its window moves, back by the next check.
    await setShellAnswer(page, MONITORS, [OWN])
    await emitShellEvent(page, 'tauri://move', null)
    await expect.poll(now).toEqual([])
    await setShellAnswer(page, MONITORS, [OWN, RIGHT])
    await expect.poll(now).toEqual([3840])

    await setShellAnswer(page, MONITORS, [OWN])
    await expect.poll(now).toEqual([])
    await expect(status).toHaveText(
      label('settings', 'sections.screens.window.isWaiting'),
    )

    await setShellAnswer(page, MONITORS, [OWN, LEFT, RIGHT])
    await expect.poll(now).toEqual([1920, 3840])
    await expect(status).toHaveText(
      label('settings', 'sections.screens.window.isOpen'),
    )
    expect((await readScreen(request, screen.id)).monitorNames).toEqual([
      'HDMI-1',
      'HDMI-2',
    ])
  })

  /** Moves the screen's window there, and waits until that is noted. */
  async function moveWindow(page: Page, x: number, monitor: string) {
    // It listens for moves once it is in its place, not as soon as it exists.
    await expect
      .poll(async () =>
        (await shellCalls(page)).some(
          ({ command, args }) =>
            command === 'plugin:event|listen' &&
            args.event === 'tauri://move' &&
            (args.target as { label?: string }).label ===
              `display-${screen.id}`,
        ),
      )
      .toBe(true)
    await setShellAnswer(page, 'plugin:window|outer_position', { x, y: 10 })
    await setShellAnswer(page, 'plugin:window|outer_size', {
      width: 800,
      height: 600,
    })
    await emitShellEvent(page, 'tauri://move', null)
    await expect
      .poll(() =>
        page.evaluate(
          (key) =>
            JSON.parse(
              localStorage.getItem('display-window-positions-v2') ?? '{}',
            )[key]?.x,
          `${screen.id}@${monitor}`,
        ),
      )
      .toBe(x)
  }

  test('a window dragged to another monitor makes that one the choice', async ({
    page,
    request,
  }) => {
    await data(request, '/api/screens', {
      ...screen,
      isActive: true,
      openOnStartup: true,
      monitorNames: ['HDMI-1'],
    })
    await desktopApp(page, [OWN, LEFT, RIGHT])
    const card = await openCard(page, screen.id)
    await expect.poll(() => displaysOf(page, screen.id)).toEqual([1920])
    await moveWindow(page, 3850, 'HDMI-2')
    await expect(card.getByTestId('screen-monitor-picker')).toContainText(
      'HDMI-2',
    )
    expect((await readScreen(request, screen.id)).monitorNames).toEqual([
      'HDMI-2',
    ])
  })

  test('with one monitor, a screen opens on it, as always, and moving it there chooses nothing', async ({
    page,
    request,
  }) => {
    await desktopApp(page, [OWN])
    const card = await openCard(page, screen.id)
    await card.getByTestId('screen-window-toggle').click()
    const windows = async () =>
      (await shellWindows(page)).filter((name) => name.startsWith('display-'))
    await expect.poll(windows).toContain(`display-${screen.id}`)
    await expect(card.getByTestId('screen-window-status')).toHaveText(
      label('settings', 'sections.screens.window.isOpen'),
    )
    // The second move is noted after whatever the first one saved.
    await moveWindow(page, 20, OWN.name)
    await moveWindow(page, 30, OWN.name)
    expect((await readScreen(request, screen.id)).monitorNames).toEqual([])
  })

  test("only a screen's first window gives the previews its size and plays the videos' sound", async ({
    context,
    request,
  }) => {
    await data(request, '/api/presentation/temporary-video', {
      mediaId: BUILT_IN_VIDEO.id,
    })
    const labels = [`display-${screen.id}`, `display-${screen.id}-2`]
    const openWindow = async (windowLabel: string, width: number) => {
      const page = await context.newPage()
      await page.setViewportSize({ width, height: 720 })
      await fakeDesktopShell(page, { windowLabel, openWindows: labels })
      // A test browser refuses sound nobody clicked for: note what is asked.
      await page.addInitScript(() => {
        HTMLMediaElement.prototype.play = async function () {
          this.dataset.hasSound = String(!this.muted)
        }
      })
      const sizes: string[] = []
      page.on('websocket', (socket) =>
        socket.on('framesent', ({ payload }) => {
          if (String(payload).includes('screen_size')) sizes.push(`${payload}`)
        }),
      )
      await page.goto(`/screen/${screen.id}`)
      return { page, sizes, video: page.getByTestId('screen-video') }
    }
    const second = await openWindow(labels[1], 1000)
    const first = await openWindow(labels[0], 1280)
    await expect(first.video).toHaveAttribute('data-has-sound', 'true')
    await expect.poll(() => first.sizes.length).toBeGreaterThan(0)
    expect(first.sizes[0]).toContain('1280')
    await expect(second.video).toHaveAttribute('data-has-sound', 'false')
    expect(second.sizes).toEqual([])

    // The first one is gone: the second takes its place.
    await second.page.evaluate(
      (gone) =>
        (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (command: string, args: object) => Promise<null>
            }
          }
        ).__TAURI_INTERNALS__.invoke('plugin:window|close', { label: gone }),
      labels[0],
    )
    await emitShellEvent(second.page, 'tauri://destroyed', null)
    await expect(second.video).toHaveAttribute('data-has-sound', 'true')
    await expect.poll(() => second.sizes.length).toBeGreaterThan(0)
    expect(second.sizes[0]).toContain('1000')
    await request.post('/api/presentation/clear-temporary')
  })
})
