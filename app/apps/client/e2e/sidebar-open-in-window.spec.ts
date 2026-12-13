import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'

/**
 * A sidebar page's right-click menu opens it in a new window, now or on every
 * click: a browser window of its own in a browser (a second open brings it
 * back instead of opening another), an app window on the desktop. The choice
 * is saved with the sidebar, and a phone, which has no windows, never offers it.
 */

const MENU = 'sidebar-context-menu'
const OPEN_IN_WINDOW = 'sidebar-menu-open-in-window'
const ALWAYS_IN_WINDOW = 'sidebar-menu-always-in-window'

const bibleLink = (page: Page) => page.getByTestId('sidebar-link-bible')
const menu = (page: Page) => page.getByTestId(MENU)

async function openBibleMenu(page: Page) {
  await bibleLink(page).click({ button: 'right' })
  await expect(menu(page)).toBeVisible()
}

/** Whether the saved sidebar has the Bible always opening in a new window. */
async function bibleAlwaysInWindow(request: APIRequestContext) {
  const config = JSON.parse(await readSidebar(request)) as {
    items: {
      id: string
      settings?: { nativeWindow?: { forceNativeWindow?: boolean } }
    }[]
  }
  const bible = config.items.find((item) => item.id === 'bible')
  return !!bible?.settings?.nativeWindow?.forceNativeWindow
}

/** The app windows the page asked the desktop shell to create for `label`. */
async function windowsCreated(page: Page, label: string) {
  return (await shellCalls(page)).filter(
    (call) =>
      call.command === 'plugin:webview|create_webview_window' &&
      (call.args.options as { label: string }).label === label,
  )
}

test.describe('Open a sidebar page in a new window', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('opens the page on its own in a browser window, once', async ({
    page,
    context,
  }) => {
    await page.goto('/songs')
    await openBibleMenu(page)

    const popupOpened = page.waitForEvent('popup')
    await menu(page).getByTestId(OPEN_IN_WINDOW).click()
    const popup = await popupOpened
    await expect(popup).toHaveURL(/\/bible\?standalone=true/)
    // The window shows just the page, without the sidebar.
    await expect(popup.getByTestId('main-sidebar')).toHaveCount(0)
    await expect(page).toHaveURL(/\/songs/)

    // A second open brings the same window back instead of another one.
    const pagesBefore = context.pages().length
    await openBibleMenu(page)
    await menu(page).getByTestId(OPEN_IN_WINDOW).click()
    await expect(menu(page)).toHaveCount(0)
    expect(context.pages()).toHaveLength(pagesBefore)
  })

  test('"Always open in a new window" sticks and makes a click open it', async ({
    page,
    request,
  }) => {
    await page.goto('/songs')
    await openBibleMenu(page)
    const always = menu(page).getByTestId(ALWAYS_IN_WINDOW)
    await expect(always).toHaveAttribute('role', 'menuitemcheckbox')
    await expect(always).toHaveAttribute('aria-checked', 'false')
    await always.click()
    await expect.poll(() => bibleAlwaysInWindow(request)).toBe(true)

    await page.reload()
    await openBibleMenu(page)
    await expect(menu(page).getByTestId(ALWAYS_IN_WINDOW)).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await page.keyboard.press('Escape')

    const popupOpened = page.waitForEvent('popup')
    await bibleLink(page).click()
    await expect(await popupOpened).toHaveURL(/\/bible\?standalone=true/)
    await expect(page).toHaveURL(/\/songs/)

    // Turned off, a click goes to the page again.
    await openBibleMenu(page)
    await menu(page).getByTestId(ALWAYS_IN_WINDOW).click()
    await expect.poll(() => bibleAlwaysInWindow(request)).toBe(false)
    await page.reload()
    await bibleLink(page).click()
    await expect(page).toHaveURL(/\/bible/)
  })

  test('works from the keyboard', async ({ page }) => {
    await page.goto('/songs')
    await bibleLink(page).focus()
    await page.keyboard.press('Shift+F10')
    await expect(menu(page).getByTestId(OPEN_IN_WINDOW)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(menu(page).getByTestId(ALWAYS_IN_WINDOW)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu(page)).toHaveCount(0)
    await expect(bibleLink(page)).toBeFocused()

    await page.keyboard.press('Shift+F10')
    const popupOpened = page.waitForEvent('popup')
    await page.keyboard.press('Enter')
    await expect(await popupOpened).toHaveURL(/\/bible\?standalone=true/)
  })

  test('Settings opens in a new window too, with nothing to arrange', async ({
    page,
  }) => {
    await page.goto('/songs')
    await page.getByTestId('sidebar-link-settings').click({ button: 'right' })
    await expect(menu(page).getByRole('menuitem')).toHaveCount(1)
    const popupOpened = page.waitForEvent('popup')
    await menu(page).getByTestId(OPEN_IN_WINDOW).click()
    await expect(await popupOpened).toHaveURL(/\/settings\?standalone=true/)
  })

  test('on the desktop, an app window that a second open focuses', async ({
    page,
  }) => {
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await openBibleMenu(page)
    await menu(page).getByTestId(OPEN_IN_WINDOW).click()
    await expect.poll(() => windowsCreated(page, 'page-bible')).toHaveLength(1)
    const [created] = await windowsCreated(page, 'page-bible')
    expect((created.args.options as { url: string }).url).toMatch(
      /\/bible\?standalone=true$/,
    )

    await openBibleMenu(page)
    await menu(page).getByTestId(OPEN_IN_WINDOW).click()
    await expect
      .poll(async () =>
        (await shellCalls(page)).some(
          (call) =>
            call.command === 'plugin:window|set_focus' &&
            call.args.label === 'page-bible',
        ),
      )
      .toBe(true)
    expect(await windowsCreated(page, 'page-bible')).toHaveLength(1)
  })

  test('a phone offers no window rows', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/songs')
    await bibleLink(page).dispatchEvent('contextmenu')
    await expect(menu(page)).toBeVisible()
    await expect(menu(page).getByTestId(OPEN_IN_WINDOW)).toHaveCount(0)
    await expect(menu(page).getByTestId(ALWAYS_IN_WINDOW)).toHaveCount(0)
  })
})
