import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { pinShellServerPort } from './helpers/desktop-shell-port'

/**
 * T-123. Each key works either only inside Church Hub or from any program, and
 * the user chooses per key (Settings → Shortcuts, next to the key).
 *  - Sidebar page keys (F4 Control Room, F5 Songs, F6 Bible, …) and page keys
 *    default to Church Hub only; presentation, livestream and OBS scene keys
 *    default to any program.
 *  - A Church Hub only sidebar key is never held by the desktop shell: the page
 *    runs it, so another program in front keeps the key.
 *  - Other Church Hub only keys are held while a Church Hub window has the
 *    keyboard, and let go as soon as none has it, whichever window lost it.
 *  - An any-program key is held all the time.
 *  - On a Linux desktop that lets no app listen for keys (Wayland), the desktop
 *    is asked for the any-program keys. The ones it refuses work inside Church
 *    Hub only, and Settings says so.
 *
 * A browser cannot press OS-wide keys, so the desktop shell is stood in for by
 * a recording `__TAURI_INTERNALS__`: the test reads which keys the app asks the
 * shell to hold, and moves the keyboard between windows.
 */

const SHORTCUTS_SETTING = '/api/settings/app_settings/global_keyboard_shortcuts'
const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'

type ShortcutsConfig = Record<string, unknown>

async function savedShortcuts(
  request: APIRequestContext,
): Promise<ShortcutsConfig | null> {
  const response = await request.get(SHORTCUTS_SETTING)
  if (!response.ok()) return null
  const { data } = await response.json()
  return data?.value ? (JSON.parse(data.value) as ShortcutsConfig) : null
}

async function saveShortcuts(
  request: APIRequestContext,
  value: ShortcutsConfig | null,
) {
  await request.post('/api/settings/app_settings', {
    data: { key: 'global_keyboard_shortcuts', value: JSON.stringify(value) },
  })
}

/** Which window has the keyboard: one of ours, or null for another program. */
type FocusedWindow = 'main' | 'screen-1' | null

interface FakeShell {
  held: Set<string>
  /** The keys the desktop itself holds for the app, on Wayland. */
  heldByDesktop: string[]
  focused: FocusedWindow
  emit: (event: string, windowLabel: string, payload?: unknown) => void
}

/**
 * Stands in for the desktop shell: records the keys it is asked to hold, and
 * moves the keyboard between the main window, a projection and another
 * program, sending each window's focus and blur events as Tauri does.
 * `granted` makes it a Wayland desktop, which grants those keys when asked.
 */
async function fakeDesktopShell(page: Page, granted: string[] | null = null) {
  await pinShellServerPort(page)
  await page.addInitScript((grantedKeys) => {
    type Target = { kind: string; label?: string }
    const callbacks = new Map<number, (event: unknown) => void>()
    const listeners: Array<{ event: string; target: Target; id: number }> = []
    let nextId = 1

    const shell = {
      held: new Set<string>(),
      heldByDesktop: [] as string[],
      focused: 'main' as string | null,
      emit(event: string, windowLabel: string, payload: unknown = null) {
        for (const listener of listeners) {
          const hears =
            listener.target.kind === 'Any' ||
            listener.target.label === windowLabel
          if (listener.event !== event || !hears) continue
          callbacks.get(listener.id)?.({
            event,
            id: listener.id,
            payload,
          })
        }
      },
    }
    ;(window as unknown as { __shell: typeof shell }).__shell = shell
    document.hasFocus = () => shell.focused === 'main'

    ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: 'main' },
        currentWebview: { windowLabel: 'main', label: 'main' },
      },
      transformCallback: (callback: (event: unknown) => void) => {
        const id = nextId++
        callbacks.set(id, callback)
        return id
      },
      unregisterCallback: (id: number) => callbacks.delete(id),
      convertFileSrc: (path: string) => path,
      invoke: async (
        command: string,
        args?: {
          shortcuts?: string[]
          keys?: Array<{ shortcut: string; description: string }>
          label?: string
          event?: string
          target?: Target
          handler?: number
        },
      ) => {
        switch (command) {
          // The app's server is the test server: without its port the app
          // polls the build's default port and never leaves the loading page
          case 'get_server_config':
            return { serverPort: Number(window.location.port) }
          case 'plugin:global-shortcut|register':
            for (const key of args?.shortcuts ?? []) shell.held.add(key)
            return null
          case 'plugin:global-shortcut|unregister_all':
            shell.held.clear()
            return null
          case 'hold_system_keys': {
            if (!grantedKeys) return null
            const asked = (args?.keys ?? []).map(({ shortcut }) => shortcut)
            shell.heldByDesktop = asked.filter((key) =>
              grantedKeys.includes(key),
            )
            return shell.heldByDesktop
          }
          case 'plugin:event|listen':
            listeners.push({
              event: args?.event ?? '',
              target: args?.target ?? { kind: 'Any' },
              id: args?.handler ?? 0,
            })
            return args?.handler
          case 'plugin:window|get_all_windows':
            return ['main', 'screen-1']
          case 'plugin:window|is_focused':
            return shell.focused === args?.label
          default:
            return null
        }
      },
    }
    if (grantedKeys) {
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Linux x86_64',
      })
      Object.defineProperty(navigator, 'userAgent', {
        get: () => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15',
      })
    }
  }, granted)
}

/** Hands the keyboard to `to`, with the blur and focus events that go with it. */
async function moveKeyboard(page: Page, to: FocusedWindow) {
  await page.evaluate((next) => {
    const shell = (window as unknown as { __shell: FakeShell }).__shell
    const previous = shell.focused
    shell.focused = next
    if (previous) shell.emit('tauri://blur', previous)
    if (next) shell.emit('tauri://focus', next)
  }, to)
}

async function heldKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => [
    ...(window as unknown as { __shell: FakeShell }).__shell.held,
  ])
}

test.describe('Shortcut scopes: where each key works', () => {
  test.describe.configure({ mode: 'serial' })

  let original: ShortcutsConfig | null = null
  let sidebarBefore = ''

  const withScopes = (
    keyScopes: Record<string, string>,
    extra: ShortcutsConfig = {},
  ): ShortcutsConfig => ({
    ...(original ?? { actions: {}, version: 1 }),
    ...extra,
    keyScopes,
  })

  test.beforeAll(async ({ request }) => {
    original = await savedShortcuts(request)
    sidebarBefore = (await (await request.get(SIDEBAR_SETTING)).json()).data
      .value as string
  })
  test.afterAll(async ({ request }) => {
    if (original) await saveShortcuts(request, original)
    await request.post('/api/settings/app_settings', {
      data: { key: 'sidebar_configuration', value: sidebarBefore },
    })
  })

  test('Church Hub only keys are let go when leaving from a projection; any-program keys and MIDI pads keep working', async ({
    page,
    request,
  }) => {
    await test.step('Church Hub only keys are let go when the user leaves from a projection; any-program keys stay', async () => {
      // Slide keys: F2 Church Hub only, F1 any program (their default). F3 is a
      // key the Bible page bound to "show slide": Church Hub only by default.
      // A MIDI pad on "start live" is the MIDI listener's, never a keyboard key
      // for the shell to hold.
      const actions = (original?.actions as object | undefined) ?? {}
      await saveShortcuts(
        request,
        withScopes(
          { F2: 'app' },
          {
            actions: {
              ...actions,
              startLive: { shortcuts: ['midi:note_on:40'], enabled: true },
              nextSlide: { shortcuts: ['F2'], enabled: true },
              prevSlide: { shortcuts: ['F1'], enabled: true },
            },
          },
        ),
      )
      const sidebar = JSON.parse(sidebarBefore) as {
        items: Array<{ id: string; settings?: Record<string, unknown> }>
      }
      for (const item of sidebar.items) {
        if (item.id === 'bible') {
          item.settings = {
            ...item.settings,
            pageShortcuts: { showSlide: ['F3'] },
          }
        }
      }
      await request.post('/api/settings/app_settings', {
        data: { key: 'sidebar_configuration', value: JSON.stringify(sidebar) },
      })

      await fakeDesktopShell(page)
      await page.goto('/bible')
      await expect(page.getByTestId('sidebar-collapse-toggle')).toBeVisible()
      await expect
        .poll(() => heldKeys(page))
        .toEqual(expect.arrayContaining(['F1', 'F2', 'F3']))

      // Presenting hands the keyboard to the projection: still Church Hub
      await moveKeyboard(page, 'screen-1')
      await page.waitForTimeout(1000)
      expect(await heldKeys(page)).toEqual(
        expect.arrayContaining(['F1', 'F2', 'F3']),
      )

      // The user switches to another program from the projection
      await moveKeyboard(page, null)
      await expect.poll(() => heldKeys(page)).toEqual(['F1'])

      // And comes back to Church Hub
      await moveKeyboard(page, 'main')
      await expect
        .poll(() => heldKeys(page))
        .toEqual(expect.arrayContaining(['F1', 'F2', 'F3']))
    })
    await test.step('a MIDI pad works from any program, next to a key on the same action, whatever its scope', async () => {
      // Next slide answers both F2 (Church Hub only) and a MIDI pad. Even a
      // "Church Hub only" scope stored for the pad must not limit it.
      const pad = 'midi:note_on:41'
      const actions = (original?.actions as object | undefined) ?? {}
      await saveShortcuts(
        request,
        withScopes(
          { F2: 'app', [pad]: 'app' },
          {
            actions: {
              ...actions,
              nextSlide: { shortcuts: ['F2', pad], enabled: true },
            },
          },
        ),
      )
      const padAction = async () => {
        const response = await request.get('/api/midi/debug-shortcuts')
        const { data } = await response.json()
        return data.shortcutMap[pad] as { type: string; action: string }
      }

      await fakeDesktopShell(page)
      await page.goto('/bible')
      await expect(page.getByTestId('sidebar-collapse-toggle')).toBeVisible()

      // In Church Hub: the key is held, the pad is the MIDI listener's
      await expect.poll(() => heldKeys(page)).toContain('F2')
      expect(await heldKeys(page)).not.toContain(pad)
      expect(await padAction()).toEqual({ type: 'global', action: 'nextSlide' })

      // Another program in front: the key is let go, the pad still runs
      await moveKeyboard(page, null)
      await expect.poll(() => heldKeys(page)).not.toContain('F2')
      expect(await heldKeys(page)).not.toContain(pad)
      expect(await padAction()).toEqual({ type: 'global', action: 'nextSlide' })
    })
  })

  test('on a Linux desktop that holds the keys itself, it is asked for the any-program ones, and Settings names those it refused', async ({
    page,
    request,
  }) => {
    // F10 opens Songs; the desktop grants it, but not F1. F2 stays with
    // Church Hub, so the desktop is never asked for it.
    const sidebar = JSON.parse(sidebarBefore) as {
      items: Array<{ id: string; settings?: Record<string, unknown> }>
    }
    for (const item of sidebar.items) {
      if (item.id === 'songs') {
        item.settings = { ...item.settings, shortcuts: ['F10'] }
      }
    }
    await request.post('/api/settings/app_settings', {
      data: { key: 'sidebar_configuration', value: JSON.stringify(sidebar) },
    })
    const actions = (original?.actions as object | undefined) ?? {}
    await saveShortcuts(
      request,
      withScopes(
        { F2: 'app', F10: 'system' },
        {
          actions: {
            ...actions,
            startLive: { shortcuts: [], enabled: false },
            stopLive: { shortcuts: [], enabled: false },
            showSlide: { shortcuts: [], enabled: false },
            nextSlide: { shortcuts: ['F2'], enabled: true },
            prevSlide: { shortcuts: ['F1'], enabled: true },
          },
        },
      ),
    )
    const heldByDesktop = () =>
      page.evaluate(
        () =>
          (window as unknown as { __shell: FakeShell }).__shell.heldByDesktop,
      )

    await fakeDesktopShell(page, ['F10', 'F2'])
    await page.goto('/settings/shortcuts')
    await expect.poll(heldByDesktop).toEqual(['F10'])
    await expect
      .poll(async () => (await heldKeys(page)).sort())
      .toEqual(['F1', 'F2'])
    const refused = page.getByTestId('refused-desktop-keys')
    await expect(refused).toContainText('F1')
    await expect(refused).not.toContainText('F10')

    // Another program in front: the desktop still sends the key it holds
    await moveKeyboard(page, null)
    await expect.poll(() => heldKeys(page)).toEqual(['F1'])
    expect(await heldByDesktop()).toEqual(['F10'])
    await page.evaluate(() =>
      (window as unknown as { __shell: FakeShell }).__shell.emit(
        'system-key',
        'main',
        'F10',
      ),
    )
    await expect(page).toHaveURL(/\/songs/)
  })
})
