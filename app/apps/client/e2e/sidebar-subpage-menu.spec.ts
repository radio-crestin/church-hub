import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'

/**
 * The sidebar's subpages (Mixing's views) and Settings have the pages'
 * right-click menu (CH-422): each opens in a window of its own, now or on every
 * click, and this window stays where it was. They have no place of their own to
 * move to or hide from, so those rows are left out.
 */

const VIEWS = [
  'mixer',
  'service',
  'console',
  'recordings',
  'rooms',
  'stream',
  'settings',
  'agents',
]

const rowOf = (page: Page, view: string) =>
  page.getByTestId(`sidebar-mixing-view-${view}`)
const settingsOf = (page: Page) => page.getByTestId('sidebar-link-settings')
const menuOf = (page: Page) => page.getByTestId('sidebar-context-menu')
/** The page shown; Songs adds its own search to its address as it settles. */
const placeOf = (page: Page) => new URL(page.url()).pathname
const openViews = (page: Page) =>
  page.getByTestId('sidebar-submenu-toggle').click()

/** The window that `act` opens. */
async function windowFrom(page: Page, act: () => Promise<void>) {
  const [opened] = await Promise.all([page.waitForEvent('popup'), act()])
  return opened
}

const openFromMenu = (page: Page) =>
  windowFrom(page, () =>
    page.getByTestId('sidebar-menu-open-in-window').click(),
  )

test.describe('Right-click menu of the sidebar’s subpages', () => {
  let original = ''

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await connectFreshPracticeMixer(request)
    original = await readSidebar(request)
    await page.setViewportSize({ width: 1280, height: 1080 })
  })

  test.afterEach(({ request }) => writeSidebar(request, original))

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  for (const collapsed of [false, true]) {
    test(`opens each view in a window that shows just it${collapsed ? ', collapsed to icons' : ''}`, async ({
      page,
    }) => {
      await page.goto('/songs')
      if (collapsed) await page.getByTestId('sidebar-collapse-toggle').click()
      await openViews(page)
      const here = placeOf(page)
      for (const view of VIEWS) {
        await rowOf(page, view).click({ button: 'right' })
        const opened = await openFromMenu(page)
        await expect(
          opened.getByTestId(`mixing-view-panel-${view}`),
        ).toBeVisible()
        await expect(opened.getByTestId('main-sidebar')).toHaveCount(0)
        await opened.close()
      }
      expect(placeOf(page)).toBe(here)
    })
  }

  test('opens Settings in a window, which stays without the sidebar as it goes on to a section', async ({
    page,
  }) => {
    await page.goto('/songs')
    const here = placeOf(page)
    await settingsOf(page).click({ button: 'right' })
    const opened = await openFromMenu(page)
    await expect(opened).toHaveURL(/\/settings\/[a-z-]+/)
    await expect(
      opened.locator('a[href*="/settings/sidebar"]').first(),
    ).toBeVisible()
    await expect(opened.getByTestId('main-sidebar')).toHaveCount(0)
    expect(placeOf(page)).toBe(here)
  })

  test('always opens the ones chosen in a new window, until that is turned off', async ({
    page,
    request,
  }) => {
    await page.goto('/songs')
    await openViews(page)
    const here = placeOf(page)
    for (const [row, id] of [
      [rowOf(page, 'rooms'), 'mixing-rooms'],
      [settingsOf(page), 'settings'],
    ] as const) {
      const always = page.getByTestId('sidebar-menu-always-in-window')
      const saved = async () =>
        (JSON.parse(await readSidebar(request)).alwaysInWindow ??
          []) as string[]

      await row.click({ button: 'right' })
      await expect(page.getByTestId('sidebar-menu-customize')).toBeVisible()
      await expect(page.getByTestId('sidebar-menu-hide')).toHaveCount(0)
      await expect(page.getByTestId('sidebar-menu-move-up')).toHaveCount(0)
      await always.click()
      await expect.poll(saved).toContain(id)
      await page.keyboard.press('Escape')
      await expect(menuOf(page)).toHaveCount(0)
      const opened = await windowFrom(page, () => row.click())
      await opened.close()
      expect(placeOf(page)).toBe(here)

      await row.click({ button: 'right' })
      await expect(always).toHaveAttribute('aria-checked', 'true')
      await always.click()
      await expect.poll(saved).not.toContain(id)
      await page.keyboard.press('Escape')
      await expect(menuOf(page)).toHaveCount(0)
    }
    await rowOf(page, 'rooms').click()
    await expect(page).toHaveURL(/\/mixing\?view=rooms$/)
  })

  test('opens from the keyboard, and Escape goes back to the row', async ({
    page,
  }) => {
    await page.goto('/songs')
    await openViews(page)
    await rowOf(page, 'console').focus()
    await page.keyboard.press('Shift+F10')
    await expect(page.getByTestId('sidebar-menu-open-in-window')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(rowOf(page, 'console')).toBeFocused()
    await page.keyboard.press('ContextMenu')
    const opened = await windowFrom(page, () => page.keyboard.press('Enter'))
    await expect(opened.getByTestId('mixing-view-panel-console')).toBeVisible()
  })

  test('the desktop app opens each view in an app window of its own', async ({
    page,
  }) => {
    await fakeDesktopShell(page)
    await page.goto('/songs')
    await openViews(page)
    const here = placeOf(page)
    for (const view of VIEWS) {
      await rowOf(page, view).click({ button: 'right' })
      await page.getByTestId('sidebar-menu-open-in-window').click()
    }
    const created = async () =>
      (await shellCalls(page))
        .filter(({ command }) => command.endsWith('create_webview_window'))
        .map(({ args }) => {
          const { label, url } = args.options as { label: string; url: string }
          const { pathname, search } = new URL(url)
          return `${label} ${pathname}${search}`
        })
        // The projector's own window opens too.
        .filter((opened) => opened.startsWith('page-'))
    await expect
      .poll(created)
      .toEqual(
        VIEWS.map(
          (view) =>
            `page-mixing-${view} /mixing?${view === 'mixer' ? '' : `view=${view}&`}standalone=true`,
        ),
      )
    expect(placeOf(page)).toBe(here)
  })

  test.describe('on a phone', () => {
    test.use({ hasTouch: true })

    test('a long press opens the menu, with no window to open, and follows nothing', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      await openViews(page)
      const here = placeOf(page)
      for (const row of [rowOf(page, 'rooms'), settingsOf(page)]) {
        await row.scrollIntoViewIfNeeded()
        const box = (await row.boundingBox())!
        const touch = {
          pointerType: 'touch',
          isPrimary: true,
          button: 0,
          clientX: box.x + 40,
          clientY: box.y + box.height / 2,
        }
        await row.dispatchEvent('pointerdown', touch)
        await expect(page.getByTestId('sidebar-menu-customize')).toBeVisible()
        await expect(
          page.getByTestId('sidebar-menu-open-in-window'),
        ).toHaveCount(0)
        await row.dispatchEvent('pointerup', touch)
        await row.dispatchEvent('click')
        expect(placeOf(page)).toBe(here)
        await page.keyboard.press('Escape')
        await expect(menuOf(page)).toHaveCount(0)
      }
    })
  })
})
