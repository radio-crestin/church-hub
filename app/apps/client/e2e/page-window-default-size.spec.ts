import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { pinShellServerPort } from './helpers/desktop-shell-port'

/**
 * A sidebar page opened in its own window comes up at 80% of the work area of
 * the monitor the main window is on, centred on it; once the operator has
 * moved or resized it, it comes back where they left it, unless that spot is
 * on a screen that is no longer plugged in.
 *
 * A browser has no windows or monitors, so the desktop shell is stood in for:
 * it reports two monitors in physical pixels, each with its own scale, and
 * records the windows the app asks it to create (whose options are logical).
 */

const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'
const BOUNDS_KEY = 'sidebar-page-window-bounds'
const PAGE_ID = 'custom_1790000000000_winsize'
const PAGE_TITLE = 'Hymnal Web'
const PAGE_URL = 'https://example.org/'
const ALWAYS_IN_A_WINDOW = {
  openInNativeWindow: true,
  autoOpenOnStartup: false,
  forceNativeWindow: true,
}

/** A Retina laptop: 3024×1964 px at 2×, menu bar on top and dock below. */
const LAPTOP = {
  name: 'Built-in Retina Display',
  scaleFactor: 2,
  position: { x: 0, y: 0 },
  size: { width: 3024, height: 1964 },
  workArea: { position: { x: 0, y: 74 }, size: { width: 3024, height: 1792 } },
}

/**
 * The display the main window is on: 2560×1440 px at 125%, right of the
 * laptop, with a 60 px taskbar along the bottom. In logical pixels its work
 * area is 2048×1104 at (3072, 0).
 */
const DESK = {
  name: 'HDMI-1',
  scaleFactor: 1.25,
  position: { x: 3840, y: 0 },
  size: { width: 2560, height: 1440 },
  workArea: {
    position: { x: 3840, y: 0 },
    size: { width: 2560, height: 1380 },
  },
}

/** 80% of DESK's work area (1638.4 × 883.2), centred on it. */
const CENTRED_ON_DESK = { x: 3277, y: 111, width: 1638, height: 883 }

interface ShellCall {
  command: string
  args: Record<string, unknown>
}

async function fakeDesktopShell(page: Page) {
  await pinShellServerPort(page)
  await page.addInitScript(
    ({ laptop, desk }) => {
      const calls: Array<{ command: string; args: unknown }> = []
      const callbacks = new Map<number, (event: unknown) => void>()
      const windows = ['main']
      let nextCallback = 1
      Object.assign(window, {
        __shellCalls: calls,
        __shellCallbacks: callbacks,
        __TAURI__: {},
        __TAURI_EVENT_PLUGIN_INTERNALS__: {
          unregisterListener: () => undefined,
        },
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label: 'main' },
            currentWebview: { windowLabel: 'main', label: 'main' },
          },
          transformCallback: (callback: (event: unknown) => void) => {
            const id = nextCallback++
            callbacks.set(id, callback)
            return id
          },
          unregisterCallback: () => undefined,
          convertFileSrc: (path: string) => path,
          invoke: async (command: string, args?: Record<string, unknown>) => {
            calls.push({
              command,
              args: JSON.parse(JSON.stringify(args ?? {})),
            })
            switch (command) {
              case 'get_server_config':
                return { serverPort: Number(window.location.port) }
              case 'plugin:window|available_monitors':
                return [laptop, desk]
              case 'plugin:window|primary_monitor':
                return laptop
              case 'plugin:window|current_monitor':
                return desk
              case 'create_native_page_window':
                windows.push(String(args?.label))
                return null
              case 'plugin:window|get_all_windows':
                return windows
              case 'plugin:webview|get_all_webviews':
                return windows.map((label) => ({ windowLabel: label, label }))
              // The page window, as the operator left it on the laptop.
              case 'plugin:window|outer_position':
                return { x: 400, y: 200 }
              case 'plugin:window|inner_size':
                return { width: 1800, height: 1200 }
              case 'plugin:window|scale_factor':
                return 2
              case 'plugin:window|is_maximized':
              case 'plugin:window|is_minimized':
                return false
              default:
                return null
            }
          },
        },
      })
    },
    { laptop: LAPTOP, desk: DESK },
  )
}

async function rememberBounds(page: Page, bounds: object) {
  await page.addInitScript(
    ({ key, id, value }) => {
      localStorage.setItem(key, JSON.stringify({ [id]: value }))
    },
    { key: BOUNDS_KEY, id: PAGE_ID, value: bounds },
  )
}

async function shellCalls(page: Page): Promise<ShellCall[]> {
  return page.evaluate(
    () => (window as unknown as { __shellCalls: ShellCall[] }).__shellCalls,
  )
}

/** The arguments of the first shell call that matches, once the app makes it. */
async function firstCallWhere(
  page: Page,
  matches: (call: ShellCall) => boolean,
): Promise<Record<string, unknown>> {
  let found: ShellCall | undefined
  await expect
    .poll(async () => {
      found = (await shellCalls(page)).find(matches)
      return found !== undefined
    })
    .toBe(true)
  return found?.args ?? {}
}

/** The arguments of the first call to `command`, once the app makes it. */
function firstCallTo(page: Page, command: string) {
  return firstCallWhere(page, (call) => call.command === command)
}

async function readSidebar(api: APIRequestContext) {
  const response = await api.get(SIDEBAR_SETTING)
  expect(response.ok()).toBe(true)
  return (await response.json()).data.value as string
}

async function writeSidebar(api: APIRequestContext, value: string) {
  const response = await api.post('/api/settings/app_settings', {
    data: { key: 'sidebar_configuration', value },
  })
  expect(response.ok()).toBe(true)
}

interface SidebarItem {
  id: string
  type: string
  builtinId?: string
  settings?: Record<string, unknown>
}

/** The sidebar with an external page and the Bible always opening in a window. */
function withWindowedPages(sidebar: string) {
  const config = JSON.parse(sidebar) as { items: SidebarItem[] }
  for (const item of config.items) {
    if (item.type === 'builtin' && item.builtinId === 'bible') {
      item.settings = {
        shortcuts: [],
        focusSearchOnNavigate: false,
        ...item.settings,
        nativeWindow: ALWAYS_IN_A_WINDOW,
      }
    }
  }
  config.items.push({
    id: PAGE_ID,
    type: 'custom',
    title: PAGE_TITLE,
    url: PAGE_URL,
    iconName: 'Globe',
    useIframeEmbedding: false,
    order: 99,
    isVisible: true,
    settings: {
      shortcuts: [],
      focusSearchOnNavigate: false,
      focusSearchShortcuts: [],
      nativeWindow: ALWAYS_IN_A_WINDOW,
    },
    iconSource: 'icon',
  } as SidebarItem)
  return JSON.stringify(config)
}

test.describe('a page opened in its own window', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
    await writeSidebar(request, withWindowedPages(original))
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('opens at 80% of the main window’s monitor, centred, and remembers where it is left in logical pixels', async ({
    page,
  }) => {
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await page.getByRole('link', { name: PAGE_TITLE }).click()
    expect(await firstCallTo(page, 'create_native_page_window')).toEqual(
      expect.objectContaining({
        label: `page-${PAGE_ID}`,
        url: PAGE_URL,
        ...CENTRED_ON_DESK,
        center: false,
      }),
    )

    // Moved onto the laptop: 400,200 and 1800×1200 px at 2× are stored as
    // 200,100 and 900×600 points, the unit the window is reopened with.
    const moved = await firstCallWhere(
      page,
      (call) =>
        call.command === 'plugin:event|listen' &&
        call.args.event === 'tauri://move',
    )
    await page.evaluate((handler) => {
      const callbacks = (
        window as unknown as {
          __shellCallbacks: Map<number, (event: unknown) => void>
        }
      ).__shellCallbacks
      callbacks.get(handler)?.({ event: 'tauri://move', id: 1, payload: {} })
    }, Number(moved.handler))
    await expect
      .poll(() =>
        page.evaluate(
          ({ key, id }) => JSON.parse(localStorage.getItem(key) ?? '{}')[id],
          { key: BOUNDS_KEY, id: PAGE_ID },
        ),
      )
      .toEqual({ x: 200, y: 100, width: 900, height: 600, maximized: false })
  })

  test('a built-in page opens at the same centred 80%', async ({ page }) => {
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await page
      .getByRole('link', { name: /^(Bible|Biblia)/ })
      .first()
      .click()
    // The projection screens open their own windows at start-up; the page's
    // is the one labelled `page-`.
    const { options } = await firstCallWhere(
      page,
      (call) =>
        call.command === 'plugin:webview|create_webview_window' &&
        String((call.args.options as { label: string }).label).startsWith(
          'page-',
        ),
    )
    expect(options).toEqual(
      expect.objectContaining({ ...CENTRED_ON_DESK, center: false }),
    )
  })

  test('comes back where it was left', async ({ page }) => {
    const leftOnLaptop = { x: 120, y: 90, width: 900, height: 600 }
    await rememberBounds(page, { ...leftOnLaptop, maximized: false })
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await page.getByRole('link', { name: PAGE_TITLE }).click()
    expect(await firstCallTo(page, 'create_native_page_window')).toEqual(
      expect.objectContaining({ ...leftOnLaptop, center: false }),
    )
  })

  test('left on a screen that is no longer plugged in, opens centred again', async ({
    page,
  }) => {
    await rememberBounds(page, {
      x: 9000,
      y: 100,
      width: 900,
      height: 600,
      maximized: false,
    })
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await page.getByRole('link', { name: PAGE_TITLE }).click()
    expect(await firstCallTo(page, 'create_native_page_window')).toEqual(
      expect.objectContaining({ ...CENTRED_ON_DESK, center: false }),
    )
  })
})
