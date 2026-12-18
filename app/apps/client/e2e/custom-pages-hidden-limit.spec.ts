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
 * Sidebar pages shown inside the app keep running hidden, so switching back
 * is instant, but not without end: each is a browser page of its own. The
 * three shown last stay; past them the one unseen longest closes and loads
 * afresh when shown again. A page counting unread messages in its title
 * (WhatsApp) always stays, or its sidebar badge would stop.
 *
 * The desktop shell is stood in for: the spec reads which webviews the app
 * asks it to create, show and close.
 */

const PAGES = ['chat', 'bible', 'hymns', 'news', 'radio'].map((name) => ({
  id: `custom_1790000000000_${name}`,
  title: `Page ${name}`,
}))
const label = (name: string) => `custom-page-custom_1790000000000_${name}`

async function webviewCalls(page: Page, command: string) {
  return (await shellCalls(page))
    .filter((call) => call.command === command)
    .map((call) => String(call.args.label))
}

async function showPage(page: Page, name: string, command: string) {
  const before = (await webviewCalls(page, command)).length
  await page.getByRole('link', { name: `Page ${name}` }).click()
  await expect
    .poll(async () => (await webviewCalls(page, command)).slice(before))
    .toContain(label(name))
}

test.describe('sidebar pages hidden in the background', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
    let sidebar = original
    for (const { id, title } of PAGES) {
      sidebar = withPage(sidebar, inAppPage(id, title, 'https://example.org/'))
    }
    await writeSidebar(request, sidebar)
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('the three shown last and any counting unread stay; the rest close', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await fakeDesktopShell(page)
    await page.goto('/songs')

    // The chat page counts unread messages in its title.
    await showPage(page, 'chat', 'create_child_webview')
    await emitShellEvent(page, 'custom-page-title', {
      label: label('chat'),
      title: '(2) Chat',
    })
    await expect(page.getByTestId(`sidebar-unread-${PAGES[0].id}`)).toHaveText(
      '2',
    )

    for (const name of ['bible', 'hymns', 'news']) {
      await showPage(page, name, 'create_child_webview')
    }
    // Hidden: chat, bible, hymns. Nothing over the limit yet.
    expect(await webviewCalls(page, 'close_child_webview')).toEqual([])

    // A fourth hidden page: bible, unseen longest, closes; chat stays.
    await showPage(page, 'radio', 'create_child_webview')
    await expect
      .poll(() => webviewCalls(page, 'close_child_webview'))
      .toEqual([label('bible')])

    // Shown again, a page still open comes back as it was…
    await showPage(page, 'hymns', 'show_child_webview')
    // …and the closed one loads afresh, closing the next unseen longest.
    await showPage(page, 'bible', 'create_child_webview')
    await expect
      .poll(() => webviewCalls(page, 'close_child_webview'))
      .toEqual([label('bible'), label('news')])

    // The chat page never closed: its badge still follows its title.
    await emitShellEvent(page, 'custom-page-title', {
      label: label('chat'),
      title: '(5) Chat',
    })
    await expect(page.getByTestId(`sidebar-unread-${PAGES[0].id}`)).toHaveText(
      '5',
    )
  })
})
