import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { dragHearsKeys, dragLetsClicksThrough } from './helpers/drag-timers'
import {
  emitShellEvent,
  fakeDesktopShell,
  shellCalls,
} from './helpers/fake-desktop-shell'
import { mixingTab, openMixingTab, tabsShown } from './helpers/mixing-tabs'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'

/**
 * Mixer's pages are tabs at its top (CH-428): the faders first, then Agents,
 * Recordings and Room. Each device moves, hides and brings back its own tabs,
 * by mouse, keyboard or touch, and finds them so after a restart; one opens in
 * a window of its own. An old address opens its page wherever that is now.
 * None of it reaches the console.
 */

const FIRST = ['Mixer', 'Agents', 'Recordings', 'Room']

const listButton = (page: Page) => page.getByTestId('mixing-tabs-list-button')
const inMenu = (page: Page, row: string) =>
  page.getByTestId(`mixing-tab-menu-${row}`)
const inList = (page: Page, what: string, tab: string) =>
  page.getByTestId(`mixing-tabs-list-${what}-${tab}`)
const placeOf = (page: Page) => {
  const { pathname, search } = new URL(page.url())
  return `${pathname}${search}`
}

async function pickInMenu(page: Page, tab: Locator, row: string) {
  await tab.click({ button: 'right' })
  await inMenu(page, row).click()
}

/** The window that `act` opens. */
async function windowFrom(page: Page, act: () => Promise<void>) {
  const [opened] = await Promise.all([page.waitForEvent('popup'), act()])
  return opened
}

/** What was changed on the mixer, ever. */
const changesMade = async (request: APIRequestContext) => {
  const res = await request.get('/api/mixing/changes?limit=5')
  return JSON.stringify((await res.json()).data)
}

test.describe('Mixer’s tabs', () => {
  let sidebar = ''

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    sidebar = await readSidebar(request)
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  test.afterEach(({ request }) => writeSidebar(request, sidebar))

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('four pages, the faders first; the side menu has one Mixer row, with Settings right below it', async ({
    page,
  }) => {
    await page.goto('/mixing')
    await expect.poll(() => tabsShown(page)).toEqual(FIRST)
    await expect(mixingTab(page, 'mixer')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByTestId('mixing-desk')).toBeVisible()

    const rows = await page
      .getByTestId('sidebar-pages')
      .locator('a')
      .evaluateAll((links) => links.map((a) => a.getAttribute('data-testid')))
    const at = rows.indexOf('sidebar-link-mixing')
    expect(rows[at + 1]).toBe('sidebar-link-settings')
    expect(rows.filter((row) => row?.includes('mixing'))).toHaveLength(1)

    for (const tab of ['agents', 'recordings', 'rooms'] as const) {
      await openMixingTab(page, tab)
      await expect(page).toHaveURL(new RegExp(`view=${tab}`))
      await expect(page.getByTestId(`mixing-view-panel-${tab}`)).toBeVisible()
      await expect(
        page.locator('[aria-selected=true][id^=mixing-tab-]'),
      ).toHaveCount(1)
    }
    await openMixingTab(page, 'mixer')
    await expect(page).toHaveURL(/\/mixing$/)
  })

  test('a tab moves by dragging, from its menu, and in the list by mouse or keys; the number keys follow, and a restart finds it so', async ({
    page,
    request,
  }) => {
    const before = await changesMade(request)
    await page.goto('/mixing')
    await expect.poll(() => tabsShown(page)).toEqual(FIRST)

    // Dragged in front of the first one; letting go doesn't open it.
    const room = (await mixingTab(page, 'rooms').boundingBox())!
    const first = (await mixingTab(page, 'mixer').boundingBox())!
    await page.mouse.move(room.x + room.width / 2, room.y + 10)
    await page.mouse.down()
    await page.mouse.move(first.x + 60, room.y + 10, { steps: 8 })
    await page.mouse.move(first.x + 4, room.y + 10, { steps: 8 })
    await page.mouse.up()
    await dragLetsClicksThrough(page)
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Room', 'Mixer', 'Agents', 'Recordings'])
    await expect(page).toHaveURL(/\/mixing$/)

    // From its menu, opened with the keyboard: focus stays on the tab.
    await mixingTab(page, 'recordings').focus()
    await page.keyboard.press('ContextMenu')
    await inMenu(page, 'left').click()
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Room', 'Mixer', 'Recordings', 'Agents'])
    await mixingTab(page, 'rooms').click({ button: 'right' })
    await expect(inMenu(page, 'left')).toBeDisabled()
    await page.keyboard.press('Escape')

    // In the list, without a mouse: picked up, one place down, put there.
    await listButton(page).click()
    await inList(page, 'drag', 'rooms').focus()
    await page.keyboard.press('Space')
    await expect(inList(page, 'drag', 'rooms')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Each step is announced once it is made; a key before that would be lost.
    const announced = page.locator('[id^="DndLiveRegion"]')
    const isOver = (view: string) =>
      expect
        .poll(() => announced.allTextContents())
        .toContainEqual(expect.stringContaining(`over droppable area ${view}.`))
    await isOver('rooms')
    await dragHearsKeys(page)
    await page.keyboard.press('ArrowDown')
    await isOver('mixer')
    await page.keyboard.press('Space')
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Room', 'Recordings', 'Agents'])
    await page.keyboard.press('Escape')

    await page.keyboard.press('2')
    await expect(page).toHaveURL(/view=rooms/)
    await page.reload()
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Room', 'Recordings', 'Agents'])

    await listButton(page).click()
    await page.getByTestId('mixing-tabs-reset').click()
    await expect.poll(() => tabsShown(page)).toEqual(FIRST)

    // By mouse a row moves held anywhere, its name too, as the list says.
    const name = inList(page, 'row', 'rooms').getByText('Room')
    const from = (await name.boundingBox())!
    const to = (await inList(page, 'row', 'agents').boundingBox())!
    await page.mouse.move(from.x + 8, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(from.x + 8, to.y + 12, { steps: 12 })
    await page.mouse.up()
    await dragLetsClicksThrough(page)
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Room', 'Agents', 'Recordings'])
    await page.getByTestId('mixing-tabs-reset').click()
    expect(await changesMade(request)).toBe(before)
  })

  test('a hidden tab stays hidden until the list brings it back, and its address still opens it; Mixer can’t be hidden', async ({
    page,
    browser,
  }) => {
    await page.goto('/mixing?view=recordings')
    await pickInMenu(page, mixingTab(page, 'recordings'), 'hide')
    // The open one: Mixer shows in its place.
    await expect(page).toHaveURL(/\/mixing$/)
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Agents', 'Room'])
    await expect(listButton(page)).toContainText('1 hidden')
    await page.reload()
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Agents', 'Room'])

    await mixingTab(page, 'mixer').click({ button: 'right' })
    await expect(inMenu(page, 'left')).toBeVisible()
    await expect(inMenu(page, 'hide')).toHaveCount(0)
    await page.keyboard.press('Escape')

    // A saved link opens it, its tab shown while it is open.
    await page.goto('/mixing?view=recordings')
    await expect(page.getByTestId('mixing-view-panel-recordings')).toBeVisible()
    await expect(mixingTab(page, 'recordings')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await openMixingTab(page, 'mixer')
    await expect(mixingTab(page, 'recordings')).toHaveCount(0)

    // Another device has its own tabs.
    const other = await browser.newPage()
    await setAppLanguage(other, 'en')
    await other.goto('/mixing')
    await expect.poll(() => tabsShown(other)).toEqual(FIRST)
    await other.close()

    await listButton(page).click()
    await expect(inList(page, 'show', 'mixer')).toHaveCount(0)
    await inList(page, 'show', 'recordings').click()
    await expect.poll(() => tabsShown(page)).toEqual(FIRST)
  })

  test('two windows of one browser have the same tabs, and neither brings back what the other hid', async ({
    page,
    context,
  }) => {
    const other = await context.newPage()
    await setAppLanguage(other, 'en')
    await page.goto('/mixing')
    await other.goto('/mixing')
    await expect.poll(() => tabsShown(other)).toEqual(FIRST)

    await pickInMenu(page, mixingTab(page, 'rooms'), 'hide')
    await expect
      .poll(() => tabsShown(other))
      .toEqual(['Mixer', 'Agents', 'Recordings'])
    await pickInMenu(other, mixingTab(other, 'recordings'), 'left')
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Recordings', 'Agents'])
    await page.reload()
    await expect
      .poll(() => tabsShown(page))
      .toEqual(['Mixer', 'Recordings', 'Agents'])
  })

  test('Escape closes a list opened over the faders, and leaves the words on the screens', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/songs', {
      data: {
        title: 'E2E Escape in Mixer',
        slides: [{ content: '<p>Praise</p>', sortOrder: 0 }],
      },
    })
    expect(created.ok()).toBe(true)
    const songId = (await created.json()).data.id as number
    const isShown = async () => {
      const res = await request.get('/api/presentation/state')
      const { data } = await res.json()
      return data.temporaryContent?.type === 'song' && !data.isHidden
    }
    try {
      const shown = await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      expect(shown.ok()).toBe(true)
      await page.goto('/mixing')
      const cleared: string[] = []
      page.on('request', (sent) => {
        if (sent.url().includes('/api/presentation/clear'))
          cleared.push(sent.url())
      })
      for (const [button, list] of [
        ['mixing-tabs-list-button', 'mixing-tabs-list'],
        ['mixing-console-badge', 'mixer-picker'],
        ['mixer-configuration', 'mixer-configurations'],
      ]) {
        await page.getByTestId(button).click()
        await expect(page.getByTestId(list), button).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.getByTestId(list), button).toHaveCount(0)
      }
      // What Escape asks of the server is sent before this answer comes.
      expect(await isShown()).toBe(true)
      expect(cleared).toEqual([])

      // With nothing open, Escape still takes the words off, as on every page.
      await page.keyboard.press('Escape')
      await expect.poll(isShown).toBe(false)
    } finally {
      await request.post('/api/presentation/clear-temporary')
      await request.delete(`/api/songs/${songId}`)
    }
  })

  test('a tab opens in a window of its own, with just its page, now or on every press', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing')
    const opened = await windowFrom(page, () =>
      pickInMenu(page, mixingTab(page, 'rooms'), 'window'),
    )
    await expect(opened.getByTestId('mixing-view-panel-rooms')).toBeVisible()
    await expect(opened.getByTestId('mixing-tabs')).toHaveCount(0)
    await expect(opened.getByTestId('main-sidebar')).toHaveCount(0)
    await expect(page).toHaveURL(/\/mixing$/)
    await opened.close()

    const always = async () =>
      (JSON.parse(await readSidebar(request)).alwaysInWindow ?? []) as string[]
    await pickInMenu(page, mixingTab(page, 'rooms'), 'always')
    await expect.poll(always).toContain('mixing-rooms')
    const again = await windowFrom(page, () => openMixingTab(page, 'rooms'))
    await again.close()
    await expect(page).toHaveURL(/\/mixing$/)

    await pickInMenu(page, mixingTab(page, 'rooms'), 'always')
    await expect.poll(always).not.toContain('mixing-rooms')
    await openMixingTab(page, 'rooms')
    await expect(page).toHaveURL(/view=rooms/)
  })

  test('in the desktop app a window left open comes back when the app starts again, one that was closed doesn’t', async ({
    page,
  }) => {
    await fakeDesktopShell(page)
    const windows = async () =>
      (await shellCalls(page))
        .filter(({ command }) => command.endsWith('create_webview_window'))
        .map(({ args }) => args.options as { label: string; url: string })
        .filter(({ label }) => label.startsWith('page-'))
        .map(({ label, url }) => {
          const { pathname, search } = new URL(url)
          return `${label} ${pathname}${search}`
        })
    const RECORDINGS =
      'page-mixing-recordings /mixing?view=recordings&alone=true&standalone=true'
    const keptOpen = () =>
      page.evaluate(() => localStorage.getItem('page-windows-left-open'))

    await page.goto('/mixing')
    await pickInMenu(page, mixingTab(page, 'recordings'), 'window')
    await expect.poll(windows).toEqual([RECORDINGS])
    await expect.poll(keptOpen).toContain('mixing-recordings')

    // The app starts again: the shell has only its main window.
    await page.goto('/songs')
    await expect.poll(windows).toEqual([RECORDINGS])

    // Closed as soon as the page listens for it, which it does once the window is there.
    await expect
      .poll(async () => {
        await emitShellEvent(page, 'tauri://destroyed', null)
        return keptOpen()
      })
      .not.toContain('mixing-recordings')
    await page.goto('/mixing')
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    expect(await windows()).toEqual([])
  })

  test('the desktop app’s windows, each with a storage of its own, have the same tabs, and a tab opens in a window from any of them', async ({
    browser,
    page: main,
  }) => {
    const context = await browser.newContext()
    const other = await context.newPage()
    await setAppLanguage(other, 'en')
    await other.setViewportSize({ width: 1280, height: 900 })
    await fakeDesktopShell(main)
    await fakeDesktopShell(other, {
      windowLabel: 'page-mixing',
      openWindows: ['main', 'page-mixing'],
      refuse: ['plugin:webview|create_webview_window'],
    })
    /** The shell's part: what one window sends reaches the other. */
    const passedOn = new Map([
      [main, 0],
      [other, 0],
    ])
    const passOn = async (from: Page, to: Page) => {
      const calls = await shellCalls(from)
      for (const { command, args } of calls.slice(passedOn.get(from))) {
        if (command.startsWith('plugin:event|emit'))
          await emitShellEvent(to, args.event as string, args.payload)
      }
      passedOn.set(from, calls.length)
    }
    const tabsOf = (shown: Page) => async () => {
      await passOn(other, main)
      await passOn(main, other)
      return tabsShown(shown)
    }
    const hide = async (from: Page, tab: string) => {
      await listButton(from).click()
      await inList(from, 'show', tab).click()
      await from.keyboard.press('Escape')
    }

    // One that opens finds the tabs as the main window has them.
    await main.goto('/mixing')
    await hide(main, 'rooms')
    await other.goto('/mixing')
    await expect.poll(tabsOf(other)).toEqual(['Mixer', 'Agents', 'Recordings'])

    await hide(other, 'recordings')
    await expect.poll(tabsOf(main)).toEqual(['Mixer', 'Agents'])

    // Only the main window may open others: it does, for the one that asks.
    await pickInMenu(other, mixingTab(other, 'agents'), 'window')
    await expect
      .poll(async () => {
        await passOn(other, main)
        return main.evaluate(() =>
          localStorage.getItem('page-windows-left-open'),
        )
      })
      .toContain('mixing-agents')

    await main.reload()
    await expect.poll(() => tabsShown(main)).toEqual(['Mixer', 'Agents'])
    await context.close()
  })

  test('an address from before the tabs opens its page where it is now', async ({
    page,
  }) => {
    // The console's parts show the console, whichever mixer was open last.
    await page.goto('/mixing?mixer=virtual')
    await expect(page.getByTestId('broadcast-view')).toBeVisible()
    for (const [old, place, shows] of [
      ['view=console&part=effects', /\/mixing$/, 'mixing-fx-racks'],
      ['view=console&part=meters', /dialog=meters/, 'mixing-meters-dialog'],
      [
        'view=console&part=snapshots',
        /dialog=snapshots/,
        'mixing-console-snapshots-dialog',
      ],
      [
        'view=console&part=routing',
        /\/settings\/mixing\/devices\//,
        'mixing-settings-mixer',
      ],
      [
        'view=console',
        /\/settings\/mixing\/devices\//,
        'mixing-settings-mixer',
      ],
      [
        'part=preferences',
        /\/settings\/mixing\/devices\//,
        'mixing-settings-mixer',
      ],
      ['view=stream', /mixer=virtual/, 'broadcast-master'],
      ['view=rooms', /view=rooms/, 'mixing-rooms'],
      ['view=service', /\/automations/, ''],
      ['view=settings&section=stage', /\/settings\/mixing\/stage/, ''],
    ] as const) {
      await page.goto(`/mixing?${old}`)
      await expect(page, old).toHaveURL(place)
      if (shows) await expect(page.getByTestId(shows), old).toBeVisible()
    }
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`the tabs read clearly in ${theme}`, async ({ page }) => {
      await page.route('**/api/settings/app_settings/theme', (route) =>
        route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
      )
      await page.goto('/mixing')
      await expect(mixingTab(page, 'mixer')).toBeVisible()
      const colours = await page.evaluate(() => {
        /** The colour behind an element: its own fill, or its first ancestor's. */
        const fillOf = (el: Element | null): string => {
          for (let at = el; at; at = at.parentElement) {
            const fill = getComputedStyle(at).backgroundColor
            if (fill !== 'rgba(0, 0, 0, 0)' && fill !== 'transparent')
              return fill
          }
          return ''
        }
        return ['mixer', 'agents'].map((tab) => {
          const el = document.getElementById(`mixing-tab-${tab}`)
          return { text: getComputedStyle(el!).color, fill: fillOf(el) }
        })
      })
      for (const { text, fill } of colours)
        expect(contrastRatio(text, fill)).toBeGreaterThanOrEqual(4.5)
    })
  }

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test.beforeEach(({ page }) =>
      page.setViewportSize({ width: 390, height: 844 }),
    )

    test('a tap switches a tab, holding one moves or hides it, and Arrange tabs brings it back', async ({
      page,
    }) => {
      await page.goto('/mixing')
      const recordings = mixingTab(page, 'recordings')
      expect((await recordings.boundingBox())?.height).toBeGreaterThanOrEqual(
        44,
      )
      await recordings.tap()
      await expect(page).toHaveURL(/view=recordings/)
      await mixingTab(page, 'mixer').tap()

      const hold = async (tab: Locator) => {
        const box = (await tab.boundingBox())!
        const touch = {
          pointerType: 'touch',
          isPrimary: true,
          button: 0,
          clientX: box.x + 20,
          clientY: box.y + box.height / 2,
        }
        await tab.dispatchEvent('pointerdown', touch)
        await expect(page.getByTestId('mixing-tab-menu')).toBeVisible()
        await tab.dispatchEvent('pointerup', touch)
        await tab.dispatchEvent('click')
      }
      await hold(recordings)
      // A phone has no windows, and the finger lifting opens nothing.
      await expect(inMenu(page, 'window')).toHaveCount(0)
      await expect(page).toHaveURL(/\/mixing$/)
      await inMenu(page, 'left').tap()
      await expect
        .poll(() => tabsShown(page))
        .toEqual(['Mixer', 'Recordings', 'Agents', 'Room'])
      await hold(recordings)
      await inMenu(page, 'hide').tap()
      await expect
        .poll(() => tabsShown(page))
        .toEqual(['Mixer', 'Agents', 'Room'])

      await page.getByTestId('mixing-actions-menu').tap()
      await page.getByTestId('mixing-arrange-tabs').tap()
      await inList(page, 'show', 'recordings').tap()
      await page.getByTestId('mixing-tabs-reset').tap()
      await page.keyboard.press('Escape')
      await expect.poll(() => tabsShown(page)).toEqual(FIRST)
      expect(placeOf(page)).toBe('/mixing')
    })
  })
})
