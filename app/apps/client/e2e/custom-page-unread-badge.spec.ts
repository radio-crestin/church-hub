import { expect, type Page, test } from '@playwright/test'

import {
  emitShellEvent,
  fakeDesktopShell,
  shellCalls,
} from './helpers/fake-desktop-shell'
import {
  inAppPage,
  readSidebar,
  withPage,
  writeSidebar,
} from './helpers/sidebar-setting'

/**
 * A sidebar page that counts something in its title, as WhatsApp Web does
 * ("(3) WhatsApp"), shows that count on its sidebar row, kept up to date while
 * the page runs hidden in the background or in a window of its own. Plain
 * "WhatsApp" means nothing unread: no badge.
 *
 * The desktop shell sends the app each page's title as it changes
 * (app/tauri/src/page_title.rs); here it is stood in for.
 */

const PAGE_ID = 'custom_1790000000000_chat'
const TITLE_EVENT = 'custom-page-title'

async function pageTitleChanged(page: Page, label: string, title: string) {
  await emitShellEvent(page, TITLE_EVENT, { label, title })
}

test.describe('a sidebar page counting unread messages in its title', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
    await writeSidebar(
      request,
      withPage(
        original,
        inAppPage(PAGE_ID, 'WhatsApp', 'https://web.whatsapp.com/'),
      ),
    )
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('shows the count on its sidebar row', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await fakeDesktopShell(page)
    await page.goto('/songs')

    const row = page.getByTestId(`sidebar-link-${PAGE_ID}`)
    const badge = page.getByTestId(`sidebar-unread-${PAGE_ID}`)
    const dot = page.getByTestId(`sidebar-unread-dot-${PAGE_ID}`)
    await expect(row).toBeVisible()
    await expect
      .poll(async () =>
        (await shellCalls(page)).some(
          (call) =>
            call.command === 'plugin:event|listen' &&
            call.args.event === TITLE_EVENT,
        ),
      )
      .toBe(true)
    await expect(badge).toHaveCount(0)

    // The page runs inside the app (hidden or not).
    await pageTitleChanged(page, `custom-page-${PAGE_ID}`, '(3) WhatsApp')
    await expect(badge).toHaveText('3')
    await expect(row).toHaveAccessibleName(
      /WhatsApp\s*(3 unread|3 mesaje necitite)/,
    )

    await pageTitleChanged(page, `custom-page-${PAGE_ID}`, 'WhatsApp')
    await expect(badge).toHaveCount(0)
    await expect(row).toHaveAccessibleName(/^WhatsApp$/)

    // The page runs in a window of its own.
    await pageTitleChanged(page, `page-${PAGE_ID}`, '(99+) WhatsApp')
    await expect(badge).toHaveText('99+')
    await expect(row).toHaveAccessibleName(
      /More than 99 unread|Peste 99 de mesaje necitite/,
    )

    // Collapsed, the sidebar shows a dot on the page's icon instead.
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expect(dot).toBeVisible()
    await expect(badge).toBeHidden()
    await expect(row).toHaveAttribute(
      'title',
      /WhatsApp · (More than 99 unread|Peste 99 de mesaje necitite)/,
    )

    // Closing its window sends an empty title: nothing counted any more.
    await pageTitleChanged(page, `page-${PAGE_ID}`, '')
    await expect(dot).toHaveCount(0)

    // Titles of other webviews, or with no leading count, change nothing.
    await pageTitleChanged(page, 'display-1', '(5) Screen')
    await pageTitleChanged(page, `page-${PAGE_ID}`, 'Chat (4)')
    await expect(dot).toHaveCount(0)
  })
})
