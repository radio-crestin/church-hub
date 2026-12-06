import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import {
  fakeDesktopShell,
  REFUSED,
  shellCalls,
} from './helpers/fake-desktop-shell'

/**
 * WhatsApp opens inside the app, not in a window of its own. Installs from
 * January 2026 until T-114 were seeded with a WhatsApp page set to "always
 * open in a window"; on its next start such an install opens it inside the
 * app, while a WhatsApp page someone set to a window keeps its window.
 *
 * Inside the app, the page is a webview over the main window's content. A
 * browser has no webviews, so the desktop shell is stood in for: it records
 * what the app asks of it and refuses, as its capabilities do, the JS
 * webview show/hide/focus calls.
 */

const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'
const SEEDED_WHATSAPP_ID = 'custom_1767730144882_yd2xnu2'
const WHATSAPP_URL = 'https://web.whatsapp.com/'

interface NativeWindow {
  openInNativeWindow: boolean
  autoOpenOnStartup: boolean
  forceNativeWindow: boolean
}

interface SidebarItem {
  id: string
  type: string
  settings?: { nativeWindow?: NativeWindow }
}

/** The WhatsApp page as the old default settings seeded it. */
function whatsAppPage(id: string, nativeWindow: NativeWindow) {
  return {
    id,
    type: 'custom',
    title: 'WhatsApp',
    url: WHATSAPP_URL,
    iconName: 'MessageSquare',
    useIframeEmbedding: false,
    order: 99,
    isVisible: true,
    settings: {
      shortcuts: [],
      focusSearchOnNavigate: false,
      focusSearchShortcuts: [],
      nativeWindow,
      iconColor: 'green',
    },
    iconSource: 'icon',
  }
}

const SEEDED_WINDOW: NativeWindow = {
  openInNativeWindow: true,
  autoOpenOnStartup: false,
  forceNativeWindow: true,
}
const IN_APP: NativeWindow = { ...SEEDED_WINDOW, forceNativeWindow: false }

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

/** The sidebar with a WhatsApp page added to it. */
function withWhatsApp(sidebar: string, nativeWindow: NativeWindow) {
  const config = JSON.parse(sidebar) as { items: unknown[] }
  config.items.push(whatsAppPage(SEEDED_WHATSAPP_ID, nativeWindow))
  return JSON.stringify(config)
}

test.describe('WhatsApp in the sidebar', () => {
  let original: string

  test.beforeEach(async ({ request }) => {
    original = await readSidebar(request)
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('opens inside the app, and again after another page', async ({
    page,
    request,
  }) => {
    await writeSidebar(request, withWhatsApp(original, IN_APP))
    await fakeDesktopShell(page)
    await page.goto('/songs')

    const whatsApp = page.getByRole('link', { name: /WhatsApp/ })
    await whatsApp.click()
    await expect(page).toHaveURL(`/custom-page/${SEEDED_WHATSAPP_ID}`)
    const label = `custom-page-${SEEDED_WHATSAPP_ID}`
    await expect
      .poll(async () =>
        (await shellCalls(page)).filter(
          (call) => call.command === 'create_child_webview',
        ),
      )
      .toEqual([
        expect.objectContaining({
          args: expect.objectContaining({ label, url: WHATSAPP_URL }),
        }),
      ])

    await page
      .getByRole('link', { name: /Songs|Cântări/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/songs/)
    await whatsApp.click()
    await expect
      .poll(async () =>
        (await shellCalls(page)).some(
          (call) =>
            call.command === 'show_child_webview' && call.args.label === label,
        ),
      )
      .toBe(true)

    const calls = await shellCalls(page)
    expect(calls.map((call) => call.command)).not.toContain(
      'create_native_page_window',
    )
    expect(calls.filter((call) => REFUSED.includes(call.command))).toEqual([])
    await expect(
      page.getByText(/cannot be embedded|nu poate fi încorporată/),
    ).toHaveCount(0)
  })

  test('set to always open in a window, it opens one', async ({
    page,
    request,
  }) => {
    await writeSidebar(request, withWhatsApp(original, SEEDED_WINDOW))
    await fakeDesktopShell(page)
    await page.goto('/songs')

    await page.getByRole('link', { name: /WhatsApp/ }).click()
    await expect
      .poll(async () => (await shellCalls(page)).map((call) => call.command))
      .toContain('create_native_page_window')
    await expect(page).toHaveURL(/\/songs/)
  })
})

test.describe('an install seeded with WhatsApp in a window', () => {
  test.describe.configure({ timeout: 600_000 })

  let server: ExtraServer

  test.beforeAll(async () => {
    server = new ExtraServer()
    await server.start()
  })

  test.afterAll(async () => {
    await server?.dispose()
  })

  test('opens it inside the app from its next start; a page set to a window by hand keeps it', async () => {
    let api = await server.adminRequest()
    const handMadeId = 'custom_1780000000000_handmade'
    const config = JSON.parse(await readSidebar(api)) as {
      items: unknown[]
    }
    config.items.push(
      whatsAppPage(SEEDED_WHATSAPP_ID, SEEDED_WINDOW),
      whatsAppPage(handMadeId, SEEDED_WINDOW),
    )

    // As an install from before this change has it: the seeded page, and
    // this start-up step never run.
    await server.stop()
    const db = new DatabaseSync(server.databasePath)
    try {
      db.prepare('UPDATE app_settings SET value = ? WHERE key = ?').run(
        JSON.stringify(config),
        'sidebar_configuration',
      )
      db.prepare('DELETE FROM app_settings WHERE key = ?').run(
        'open_shipped_whatsapp_in_app_v1',
      )
    } finally {
      db.close()
    }
    await server.start()
    api = await server.adminRequest()

    const nativeWindowOf = async (id: string) => {
      const items = (
        JSON.parse(await readSidebar(api)) as {
          items: SidebarItem[]
        }
      ).items
      return items.find((item) => item.id === id)?.settings?.nativeWindow
    }
    expect(await nativeWindowOf(SEEDED_WHATSAPP_ID)).toEqual(IN_APP)
    expect(await nativeWindowOf(handMadeId)).toEqual(SEEDED_WINDOW)

    // Turned back to a window, it stays one on the starts after.
    const turnedBack = JSON.parse(await readSidebar(api)) as {
      items: SidebarItem[]
    }
    for (const item of turnedBack.items) {
      if (item.id === SEEDED_WHATSAPP_ID && item.settings) {
        item.settings.nativeWindow = SEEDED_WINDOW
      }
    }
    await writeSidebar(api, JSON.stringify(turnedBack))
    await server.stop()
    await server.start()
    api = await server.adminRequest()
    expect(await nativeWindowOf(SEEDED_WHATSAPP_ID)).toEqual(SEEDED_WINDOW)
  })
})
