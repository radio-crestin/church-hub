import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  fakeDesktopShell,
  type ShellCall,
  shellCalls,
} from './helpers/fake-desktop-shell'

/**
 * A sidebar page shown inside the app sits exactly over the page area: right
 * of the sidebar, below the title bar, never over them, and stays there when
 * the window is resized or the sidebar collapses.
 *
 * The page is a webview the desktop shell lays over the main window, so the
 * shell is stood in for. The app tells it the page area in its own CSS pixels
 * with its viewport's size; the shell adds what only it knows (the macOS
 * title bar over the app's webview, the app's zoom), which its Rust unit
 * tests cover (app/tauri/src/page_area.rs).
 */

const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'
const PAGE_ID = 'custom_1790000000000_inapp'
const LABEL = `custom-page-${PAGE_ID}`

interface PageArea {
  x: number
  y: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
}

const hymnalPage = {
  id: PAGE_ID,
  type: 'custom',
  title: 'Hymnal Web',
  url: 'https://example.org/',
  iconName: 'Globe',
  useIframeEmbedding: false,
  order: 99,
  isVisible: true,
  settings: {
    shortcuts: [],
    focusSearchOnNavigate: false,
    focusSearchShortcuts: [],
    nativeWindow: {
      openInNativeWindow: false,
      autoOpenOnStartup: false,
      forceNativeWindow: false,
    },
  },
  iconSource: 'icon',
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

function withHymnal(sidebar: string) {
  const config = JSON.parse(sidebar) as { items: unknown[] }
  config.items.push(hymnalPage)
  return JSON.stringify(config)
}

/** The page area as the app lays it out now, measured independently. */
async function pageAreaOnScreen(page: Page): Promise<PageArea> {
  return page.evaluate(() => {
    const main = document.querySelector('main') as HTMLElement
    const sidebar = document.querySelector(
      '[data-testid="main-sidebar"]',
    ) as HTMLElement
    const scroller = main.firstElementChild as HTMLElement
    const top =
      scroller.getBoundingClientRect().top +
      Number.parseFloat(getComputedStyle(scroller).paddingTop)
    const left = sidebar.getBoundingClientRect().right
    return {
      x: left,
      y: top,
      width: main.getBoundingClientRect().right - left,
      height: scroller.getBoundingClientRect().bottom - top,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    }
  })
}

function sameArea(sent: PageArea | undefined, onScreen: PageArea): boolean {
  if (!sent) return false
  return (Object.keys(onScreen) as Array<keyof PageArea>).every(
    (key) => Math.abs(sent[key] - onScreen[key]) < 0.01,
  )
}

/** Lets the app answer what changed: two animation frames. */
async function nextFrames(page: Page) {
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  )
}

/** The page area the app last sent the shell for the page's webview. */
async function lastAreaSent(page: Page): Promise<PageArea | undefined> {
  const placements = (await shellCalls(page)).filter(
    (call: ShellCall) =>
      [
        'create_child_webview',
        'show_child_webview',
        'update_child_webview',
      ].includes(call.command) && call.args.label === LABEL,
  )
  return placements.at(-1)?.args.area as PageArea | undefined
}

async function expectWebviewOverPageArea(page: Page) {
  await expect
    .poll(async () => {
      const sent = await lastAreaSent(page)
      const onScreen = await pageAreaOnScreen(page)
      return sameArea(sent, onScreen)
    })
    .toBe(true)
  return (await lastAreaSent(page)) as PageArea
}

test.describe('a sidebar page shown inside the app', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
    await writeSidebar(request, withHymnal(original))
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('sits over the page area and follows it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await page.getByRole('link', { name: /Hymnal Web/ }).click()
    await expect(page).toHaveURL(`/custom-page/${PAGE_ID}`)
    await expect
      .poll(async () =>
        (await shellCalls(page)).some(
          (call) => call.command === 'create_child_webview',
        ),
      )
      .toBe(true)

    const opened = await expectWebviewOverPageArea(page)
    const sidebar = await page.getByTestId('main-sidebar').boundingBox()
    expect(opened.x).toBeCloseTo((sidebar?.x ?? 0) + (sidebar?.width ?? 0), 1)
    expect(opened.x).toBeGreaterThan(0)
    expect(opened.x + opened.width).toBe(1280)
    expect(opened.y + opened.height).toBe(800)
    expect(opened).toMatchObject({ viewportWidth: 1280, viewportHeight: 800 })

    await page.setViewportSize({ width: 1100, height: 700 })
    const resized = await expectWebviewOverPageArea(page)
    expect(resized).toMatchObject({ viewportWidth: 1100, viewportHeight: 700 })
    expect(resized.x + resized.width).toBe(1100)
    expect(resized.y + resized.height).toBe(700)

    await page.getByTestId('sidebar-collapse-toggle').click()
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-collapsed',
      'true',
    )
    const collapsed = await expectWebviewOverPageArea(page)
    expect(collapsed.x).toBeLessThan(resized.x)
    expect(collapsed.x + collapsed.width).toBe(1100)

    // Hidden once the app goes to a page of its own, and left alone there.
    await page
      .getByRole('link', { name: /Songs|Cântări/ })
      .first()
      .click()
    await expect
      .poll(async () =>
        (await shellCalls(page)).some(
          (call) =>
            call.command === 'hide_child_webview' && call.args.label === LABEL,
        ),
      )
      .toBe(true)
    const callsWhenHidden = (await shellCalls(page)).length
    await page.setViewportSize({ width: 1200, height: 760 })
    await nextFrames(page)
    const afterHidden = (await shellCalls(page)).slice(callsWhenHidden)
    expect(
      afterHidden.filter((call) => call.command === 'update_child_webview'),
    ).toEqual([])
  })
})
