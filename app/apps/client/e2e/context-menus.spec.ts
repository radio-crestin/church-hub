import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Right-click menus on a song row, a Bible verse and a sidebar page: one shared
 * menu that marks, adds to a presentation and so on, opened by a right-click,
 * a long press or the keyboard (Menu key / Shift+F10), driven by the arrows and
 * closed by Escape without the page's own Escape (hide the slide) firing.
 */

const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'

async function createSong(request: APIRequestContext, title: string) {
  const response = await request.post('/api/songs', {
    data: { title, slides: [{ content: `${title} lyrics`, sortOrder: 0 }] },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number; title: string }
}

async function createProgram(request: APIRequestContext, title: string) {
  const response = await request.post('/api/schedules', { data: { title } })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as { id: number; title: string }
}

async function programItems(request: APIRequestContext, scheduleId: number) {
  const response = await request.get(`/api/schedules/${scheduleId}`)
  const { data } = await response.json()
  return (data.items ?? []) as Array<{ songId?: number | null }>
}

async function songBookmarks(request: APIRequestContext) {
  const response = await request.get('/api/song-bookmarks')
  return (await response.json()).data as Array<{ id: number; songId: number }>
}

async function bibleBookmarks(request: APIRequestContext) {
  const response = await request.get('/api/bible-bookmarks')
  return (await response.json()).data as Array<{ id: number; verseId: number }>
}

/**
 * Puts the sidebar back as it was: the saved configuration, or with Music back
 * in its default section when there was none saved.
 */
async function restoreSidebar(
  request: APIRequestContext,
  original: string | null,
) {
  let value = original
  if (value === null) {
    const current = await request.get(SIDEBAR_SETTING)
    const config = JSON.parse((await current.json()).data.value) as {
      items: Array<{ id: string; group?: string }>
    }
    for (const item of config.items) {
      if (item.id === 'music') delete item.group
    }
    value = JSON.stringify(config)
  }
  await request.post('/api/settings/app_settings', {
    data: { key: 'sidebar_configuration', value },
  })
}

/** The menu panel (level 0) and its submenu. */
const menu = (page: Page, testId: string) => page.getByTestId(testId)
const submenu = (page: Page, testId: string) =>
  page.getByTestId(`${testId}-submenu`)

/** The menu lies wholly inside the window. */
async function expectOnScreen(page: Page, panel: Locator) {
  const box = await panel.boundingBox()
  const viewport = page.viewportSize()
  if (!box || !viewport) throw new Error('menu or viewport has no size')
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
}

test.describe('Right-click menus', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize({ width: 1440, height: 900 })
  })

  test('a song row marks the song and adds it to a chosen presentation', async ({
    page,
    request,
  }) => {
    const uniq = Date.now()
    const song = await createSong(request, `E2E Menu Song ${uniq}`)
    const program = await createProgram(request, `E2E Menu Program ${uniq}`)

    try {
      await page.goto(`/songs?q=${encodeURIComponent(song.title)}`)
      const row = page
        .getByTestId('song-card')
        .filter({ hasText: song.title })
        .first()
      await expect(row).toBeVisible({ timeout: 15000 })

      // Right-click: the menu opens at the pointer, nothing is opened.
      await row.click({ button: 'right' })
      const panel = menu(page, 'song-context-menu')
      await expect(panel).toBeVisible()
      await expect(page).toHaveURL(/\/songs(\?|$)/)
      await expectOnScreen(page, panel)

      // Mark it: the row's own bookmark button lights up.
      await panel.getByTestId('song-menu-bookmark').click()
      await expect(panel).toHaveCount(0)
      await expect(row.getByTestId('song-card-bookmark')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect
        .poll(async () =>
          (await songBookmarks(request)).some((b) => b.songId === song.id),
        )
        .toBe(true)

      // Add it to the presentation picked from the submenu.
      await row.click({ button: 'right' })
      await panel.getByTestId('add-to-program').hover()
      const programs = submenu(page, 'song-context-menu')
      await expect(programs).toBeVisible()
      await expectOnScreen(page, programs)
      await programs
        .getByTestId('add-to-program-option')
        .filter({ hasText: program.title })
        .click()
      await expect(panel).toHaveCount(0)
      await expect
        .poll(async () =>
          (await programItems(request, program.id)).map((i) => i.songId),
        )
        .toContain(song.id)

      // The menu now offers to remove the mark, and does.
      await row.click({ button: 'right' })
      await expect(panel.getByTestId('song-menu-bookmark')).toHaveText(
        /Remove bookmark/i,
      )
      await panel.getByTestId('song-menu-bookmark').click()
      await expect(row.getByTestId('song-card-bookmark')).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    } finally {
      for (const bookmark of await songBookmarks(request)) {
        if (bookmark.songId === song.id) {
          await request.delete(`/api/song-bookmarks/${bookmark.id}`)
        }
      }
      await request.delete(`/api/schedules/${program.id}`).catch(() => {})
      await request.delete(`/api/songs/${song.id}`).catch(() => {})
    }
  })

  test('the keyboard opens, walks and closes a song menu', async ({
    page,
    request,
  }) => {
    const uniq = Date.now()
    const song = await createSong(request, `E2E Menu Keys ${uniq}`)

    try {
      await page.goto(`/songs?q=${encodeURIComponent(song.title)}`)
      const row = page
        .getByTestId('song-card')
        .filter({ hasText: song.title })
        .first()
      await expect(row).toBeVisible({ timeout: 15000 })

      // Shift+F10 on the focused row opens its menu with the first row in focus.
      await row.getByTestId('song-card-open').focus()
      await page.keyboard.press('Shift+F10')
      const panel = menu(page, 'song-context-menu')
      await expect(panel).toBeVisible()
      await expect(panel.getByTestId('song-menu-open')).toBeFocused()

      // The arrows walk the rows and wrap; the submenu opens to the right.
      await page.keyboard.press('ArrowDown')
      await expect(panel.getByTestId('song-menu-open')).not.toBeFocused()
      await page.keyboard.press('End')
      await page.keyboard.press('ArrowDown')
      await expect(panel.getByTestId('song-menu-open')).toBeFocused()

      // Escape closes it and gives the focus back to the row.
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      await expect(row.getByTestId('song-card-open')).toBeFocused()

      // The Menu key does the same; Enter runs the row in focus (Open).
      await page.keyboard.press('ContextMenu')
      await expect(panel).toBeVisible()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(new RegExp(`/songs/${song.id}`))
    } finally {
      await request.delete(`/api/songs/${song.id}`).catch(() => {})
    }
  })

  test('a long press opens a song menu on a touch screen', async ({
    page,
    request,
  }) => {
    const uniq = Date.now()
    const song = await createSong(request, `E2E Menu Touch ${uniq}`)

    try {
      await page.goto(`/songs?q=${encodeURIComponent(song.title)}`)
      const row = page
        .getByTestId('song-card')
        .filter({ hasText: song.title })
        .first()
      await expect(row).toBeVisible({ timeout: 15000 })

      const box = await row.boundingBox()
      if (!box) throw new Error('row has no size')
      const at = { clientX: box.x + 40, clientY: box.y + box.height / 2 }
      await row.dispatchEvent('pointerdown', {
        pointerType: 'touch',
        isPrimary: true,
        pointerId: 7,
        button: 0,
        ...at,
      })
      const panel = menu(page, 'song-context-menu')
      await expect(panel).toBeVisible({ timeout: 2000 })
      await row.dispatchEvent('pointerup', { pointerType: 'touch', ...at })
      // The finger lifting does not also open the song.
      await row.getByTestId('song-card-open').dispatchEvent('click')
      await expect(page).toHaveURL(/\/songs(\?|$)/)

      // A tap elsewhere closes it.
      await page.mouse.click(1000, 40)
      await expect(panel).toHaveCount(0)
    } finally {
      await request.delete(`/api/songs/${song.id}`).catch(() => {})
    }
  })

  test('a Bible verse marks the verse and adds it to a presentation', async ({
    page,
    request,
  }) => {
    const uniq = Date.now()
    const program = await createProgram(request, `E2E Menu Verse ${uniq}`)
    const before = new Set((await bibleBookmarks(request)).map((b) => b.id))
    await request.post('/api/presentation/clear-temporary').catch(() => {})

    try {
      await page.goto('/bible')
      await page.getByRole('button', { name: 'Ioan', exact: true }).click()
      await page.getByRole('button', { name: '3', exact: true }).click()
      const verse = page
        .getByTestId('bible-verse-row')
        .filter({ hasText: 'Fiindcă atât de mult' })
      await expect(verse).toBeVisible({ timeout: 15000 })

      await verse.click({ button: 'right' })
      const panel = menu(page, 'verse-context-menu')
      await expect(panel).toBeVisible()
      await expectOnScreen(page, panel)

      // Mark it: it shows up in Marcaje.
      await panel.getByTestId('verse-menu-bookmark').click()
      await expect
        .poll(async () =>
          (await bibleBookmarks(request)).filter((b) => !before.has(b.id)),
        )
        .toHaveLength(1)

      // Add it to the presentation picked from the submenu.
      await verse.click({ button: 'right' })
      await panel.getByTestId('add-to-program').click()
      await submenu(page, 'verse-context-menu')
        .getByTestId('add-to-program-option')
        .filter({ hasText: program.title })
        .click()
      // A passage is stored as one "Versete Biblice" slide holding it.
      await expect
        .poll(async () =>
          JSON.stringify(await programItems(request, program.id)),
        )
        .toMatch(/versete_tineri[\s\S]*3:16|3:16[\s\S]*versete_tineri/)

      // From the keyboard: Show on screen, then Shift+F10 on the verse in
      // focus; Escape closes the menu and leaves the verse on screen.
      await verse.click({ button: 'right' })
      await panel.getByTestId('verse-menu-present').click()
      await expect
        .poll(async () => {
          const state = await request.get('/api/presentation/state')
          return (await state.json()).data?.temporaryContent?.type
        })
        .toBe('bible')
      await page.keyboard.press('Shift+F10')
      await expect(panel).toBeVisible()
      await expect(panel.getByTestId('verse-menu-present')).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(panel.getByTestId('verse-menu-bookmark')).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      const state = await request.get('/api/presentation/state')
      const { data } = await state.json()
      expect(data?.temporaryContent?.type).toBe('bible')
      expect(data?.isHidden).toBeFalsy()
    } finally {
      for (const bookmark of await bibleBookmarks(request)) {
        if (!before.has(bookmark.id)) {
          await request.delete(`/api/bible-bookmarks/${bookmark.id}`)
        }
      }
      await request.post('/api/presentation/clear-temporary').catch(() => {})
      await request.delete(`/api/schedules/${program.id}`).catch(() => {})
    }
  })

  test('a menu opened at the window corner stays on screen', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 640 })
    await page.goto('/bible')
    await page.getByRole('button', { name: 'Ioan', exact: true }).click()
    await page.getByRole('button', { name: '3', exact: true }).click()
    const rows = page.getByTestId('bible-verse-row')
    await expect(rows.first()).toBeVisible({ timeout: 15000 })

    // The verse row at the very bottom of the list, near the window's edge.
    const scroller = await page.getByTestId('bible-verses-scroll').boundingBox()
    if (!scroller) throw new Error('verse list has no size')
    await page.mouse.click(
      scroller.x + scroller.width - 24,
      scroller.y + scroller.height - 8,
      { button: 'right' },
    )
    const panel = menu(page, 'verse-context-menu')
    await expect(panel).toBeVisible()
    await expectOnScreen(page, panel)
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  })

  test('a sidebar page moves to another section from its menu', async ({
    page,
    request,
  }) => {
    const saved = await request.get(SIDEBAR_SETTING)
    const original =
      saved.status() === 200
        ? ((await saved.json()).data.value as string)
        : null
    const sidebar = page.getByTestId('main-sidebar')
    const tools = sidebar.getByRole('region', { name: 'Tools' })
    const library = sidebar.getByRole('region', { name: 'Resources' })

    try {
      await page.goto('/songs')
      const music = page.getByTestId('sidebar-link-music')
      await expect(library.getByTestId('sidebar-link-music')).toBeVisible({
        timeout: 15000,
      })

      await music.click({ button: 'right' })
      const panel = menu(page, 'sidebar-context-menu')
      await expect(panel).toBeVisible()
      // Right-clicking a page opens its menu, not the page.
      await expect(page).toHaveURL(/\/songs/)

      await panel.getByTestId('sidebar-menu-move-to-group').hover()
      const groups = submenu(page, 'sidebar-context-menu')
      await expect(
        groups.getByTestId('sidebar-menu-group-library'),
      ).toHaveAttribute('aria-checked', 'true')
      await groups.getByTestId('sidebar-menu-group-tools').click()
      await expect(tools.getByTestId('sidebar-link-music')).toBeVisible()
      await expect(library.getByTestId('sidebar-link-music')).toHaveCount(0)

      // From the keyboard: Shift+F10 on the focused page, Escape closes and
      // the focus goes back to it.
      await page.getByTestId('sidebar-link-music').focus()
      await page.keyboard.press('Shift+F10')
      await expect(panel).toBeVisible()
      await expect(
        panel.getByTestId('sidebar-menu-open-elsewhere'),
      ).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      await expect(page.getByTestId('sidebar-link-music')).toBeFocused()
    } finally {
      await restoreSidebar(request, original)
    }
  })
})
