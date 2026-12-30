import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { canBeBusy } from './helpers/busy-page'
import { startWithCollapsedSidebar } from './helpers/collapsed-sidebar'
import { rememberAppSettings } from './helpers/keep-app-settings'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'
import { inAppPage, withPage } from './helpers/sidebar-setting'
import type {
  TerminalInfo,
  WaitingPrompt,
} from '../src/features/mixing/terminals/types'

/**
 * A page the user leaves is hidden, not closed (features/kept-pages): going
 * back shows it at once as it was left, then brings in what changed; hidden,
 * it does no work, and it never acts again on return. A computer keeps every
 * page, a small one too; a phone the last four.
 */

const DESKTOP = { width: 1400, height: 900 }

/** The sidebar's pages, by their link. */
const PAGES = [
  'songs',
  'bible',
  'schedules',
  'present',
  'gallery',
  'livestream',
  'videos',
  'music',
  'song_key',
  'live_translation',
  'chat',
  'automations',
  'mixing',
  'settings',
]

/** Writes the app makes on its own, and Mixing's reads, which go by POST. */
const NOT_ACTIONS = /\/api\/(client-activity|mixing\/tools\/)/

const stamp = Date.now()
const TITLE = `E2E Kept ${stamp}`
const songIds: number[] = []
let programId = 0

const songTitle = (n: number) => `${TITLE} ${String(n).padStart(2, '0')}`

async function createSong(
  request: APIRequestContext,
  title: string,
  slideCount = 3,
) {
  const created = await request.post('/api/songs', {
    data: {
      title,
      slides: Array.from({ length: slideCount }, (_, i) => i + 1).map((n) => ({
        content: `<p>${title} ${n}</p>`,
        sortOrder: n,
      })),
    },
  })
  expect(created.status()).toBe(201)
  return ((await created.json()).data as { id: number }).id
}

/** The song editor's title field, the first of its details. */
const titleField = (page: Page) =>
  page.getByTestId('song-editor-details').locator('input').first()

/** A new program's name, which only its Save button keeps. */
const programName = (page: Page) => page.getByLabel('Title', { exact: true })

const link = (page: Page, id: string) => page.getByTestId(`sidebar-link-${id}`)

/** Closes the menu a question was over, which listens again a moment after it. */
const closeMenu = (page: Page) =>
  expect(async () => {
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0, { timeout: 500 })
  }).toPass()

/** The browser says it runs on a small computer, whatever this one is. */
const onSmallComputer = (page: Page) =>
  page.addInitScript(() => {
    for (const of of ['hardwareConcurrency', 'deviceMemory']) {
      Object.defineProperty(Navigator.prototype, of, { get: () => 2 })
    }
  })

/** The clock is ten minutes later from here on. */
const letTenMinutesPass = (page: Page) =>
  page.evaluate(() => {
    const now = Date.now
    Date.now = () => now() + 10 * 60_000
  })

/** Another page of the app, as a link of its own would open it. */
const openPath = (page: Page, path: string) =>
  page.evaluate((to) => history.pushState({}, '', to), path)

/** The page that shows, its own box. */
const shownBox = () =>
  [...document.querySelectorAll<HTMLElement>('[data-page-area] > * > *')].find(
    (el) => el.style.display !== 'none',
  )

/** Opens another page, and waits until it is the one that shows. */
async function showPath(page: Page, path: string) {
  const left = await page.evaluateHandle(shownBox)
  await openPath(page, path)
  await expect
    .poll(async () => {
      const shown = await page.evaluateHandle(shownBox)
      return shown.evaluate((el, left) => el === left, left)
    })
    .toBe(false)
}

/** How far each area of the page is scrolled, those at their top aside. */
const places = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-page-scroll], [data-page-scroll] *')]
      .filter((area) => area.scrollTop > 0)
      .map((area) => Math.round(area.scrollTop)),
  )

/**
 * Scrolls on by hand from where the page put itself, `leave`s, comes `back`,
 * and finds it in the same place.
 */
async function expectStaysScrolled(
  page: Page,
  scroll: () => Promise<unknown>,
  leave: () => Promise<unknown>,
  back: () => Promise<unknown>,
) {
  const shown = await page.evaluateHandle(shownBox)
  const isShown = () =>
    shown.evaluate((box) => box!.isConnected && box!.style.display !== 'none')
  // The page's own scrolling, which ends 600 ms after what it follows moved,
  // is over before, and would have moved it again after.
  await page.waitForTimeout(900)
  const before = await places(page)
  await scroll()
  await expect.poll(() => places(page)).not.toEqual(before)
  await page.waitForTimeout(400)
  const left = await places(page)
  await leave()
  await expect.poll(isShown).toBe(false)
  await back()
  await expect.poll(isShown).toBe(true)
  await page.waitForTimeout(900)
  expect(await places(page)).toEqual(left)
}

const presentation = async (request: APIRequestContext) =>
  (await (await request.get('/api/presentation/state')).json()).data

interface LeftPage {
  box: Element
  text: string
}

/**
 * The page's own box, and what it says: numbers aside, which count on (a
 * meter, a free disk).
 */
const markPage = (page: Page, name: string) =>
  page.evaluate((name) => {
    const boxes = document.querySelectorAll<HTMLElement>(
      '[data-page-area] > * > *',
    )
    const box = [...boxes].find((el) => el.style.display !== 'none')!
    const win = window as unknown as { __left?: Record<string, LeftPage> }
    win.__left ??= {}
    win.__left[name] = { box, text: box.innerText.replace(/\d+/g, '#') }
  }, name)

/**
 * Follows the frames after the click until the marked page is painted. Its
 * text is read once the browser laid that frame out, right before it paints:
 * earlier, what is drawn only in view (the mixer's strips) isn't in it yet.
 */
const watchReturn = (page: Page, name: string) =>
  page.evaluate((name) => {
    const { box, text } = (
      window as unknown as { __left: Record<string, LeftPage> }
    ).__left[name]!
    const href = location.href
    const probe = { frames: -1, firstText: '' }
    Object.assign(window, { __return: probe })
    const tick = () => {
      if (location.href !== href) probe.frames++
      const el = box as HTMLElement
      if (el.isConnected && el.style.display !== 'none') {
        new ResizeObserver((_, observer) => {
          observer.disconnect()
          const now = el.innerText.replace(/\d+/g, '#')
          probe.firstText =
            now === text ? 'as left' : `was: ${text}\n\nis: ${now}`
        }).observe(document.body)
        return
      }
      if (probe.frames < 300) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, name)

const isKept = (page: Page, name: string) =>
  page.evaluate(
    (name) =>
      (window as unknown as { __left: Record<string, LeftPage> }).__left[name]!
        .box.isConnected,
    name,
  )

/** Frames allowed between the address changing and the page painted. */
const MAX_FRAMES = 2

async function expectBackAsLeft(page: Page, name: string) {
  const readProbe = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __return: { frames: number; firstText: string }
          }
        ).__return,
    )
  await expect
    .poll(async () => (await readProbe()).firstText, { message: name })
    .not.toBe('')
  const probe = await readProbe()
  expect(probe.firstText, `${name}: its first frame`).toBe('as left')
  expect(
    probe.frames,
    `${name}: frames from the address to the page`,
  ).toBeLessThanOrEqual(MAX_FRAMES)
}

/** What the page asked the server to do, from now on. */
function watchActions(page: Page): string[] {
  const actions: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() === 'GET' || NOT_ACTIONS.test(pathname)) return
    actions.push(`${request.method()} ${pathname}`)
  })
  return actions
}

test.beforeAll(async ({ request }) => {
  for (let n = 1; n <= 40; n++) {
    songIds.push(await createSong(request, songTitle(n)))
  }
  const program = await request.post('/api/schedules', {
    data: { title: TITLE },
  })
  programId = (await program.json()).data.id
  for (const songId of songIds.slice(0, 3)) {
    await request.post(`/api/schedules/${programId}/items`, {
      data: { songId },
    })
  }
})

test.afterAll(async ({ request }) => {
  await resetPracticeMixer(request)
  await request.post('/api/presentation/clear-temporary')
  await request.delete(`/api/schedules/${programId}`)
  for (const songId of songIds) await request.delete(`/api/songs/${songId}`)
})

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

test.describe('on a computer', () => {
  test.beforeEach(async ({ page }) => {
    await onSmallComputer(page)
    await page.setViewportSize(DESKTOP)
  })

  test('every page comes back at once as it was left, does nothing again, and leaves the projector alone', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    // With a mixer: its page is the fullest one, and draws only what is in view.
    await connectFreshPracticeMixer(request)
    await page.goto('/bible?book=43&bookName=Ioan&chapter=3')
    await expect(page.locator('[data-verse]').first()).toBeVisible()
    await page.goto(`/schedules/${programId}`)
    await expect(page.getByTestId('schedule-title-edit')).toBeVisible()
    await page.goto(`/songs/${songIds[0]}`)
    await expect(page.getByTestId('song-actions-menu')).toBeVisible()
    await request.post('/api/presentation/temporary-song', {
      data: { songId: songIds[0], slideIndex: 1 },
    })
    const onScreen = await presentation(request)

    for (const id of [...PAGES.slice(1), PAGES[0]!]) {
      await link(page, id).click()
      // Whatever it loads has had time to show.
      await page.waitForTimeout(700)
      await markPage(page, id)
    }

    const actions = watchActions(page)
    for (const id of [...PAGES.slice(1), PAGES[0]!]) {
      await watchReturn(page, id)
      await link(page, id).click()
      await expectBackAsLeft(page, id)
      await page.waitForTimeout(150)
    }
    expect(actions, 'done again on return').toEqual([])
    expect(await presentation(request)).toEqual(onScreen)
  })

  test('the search, the scroll and the open section wait where they were, by the menu, a shortcut and Back', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    // Shift+F9 opens Songs, without going to its search.
    await page.route(
      '**/api/settings/app_settings/sidebar_configuration',
      async (route) => {
        const response = await route.fetch()
        const body = await response.json()
        const config = JSON.parse(body.data.value)
        for (const item of config.items) {
          if (item.id !== 'songs') continue
          item.settings = {
            ...item.settings,
            shortcuts: ['Shift+F9'],
            focusSearchShortcuts: [],
          }
        }
        body.data.value = JSON.stringify(config)
        await route.fulfill({ response, json: body })
      },
    )

    await page.goto('/songs')
    await page.getByTestId('songs-search').fill(TITLE)
    const row = page.getByTestId('song-card-title').getByText(songTitle(30))
    await expect(page.getByTestId('song-card').first()).toContainText(TITLE)
    await expect(page).toHaveURL(/q=E2E/)
    await page.getByTestId('song-card').first().hover()
    await expect(async () => {
      await page.mouse.wheel(0, 300)
      await expect(row).toBeInViewport({ ratio: 1, timeout: 200 })
    }).toPass()
    await page.waitForTimeout(500)
    const place = await row.boundingBox()

    const expectSongsAsLeft = async () => {
      await expect(row).toBeInViewport()
      expect(await row.boundingBox()).toEqual(place)
      await expect(page.getByTestId('songs-search')).toHaveValue(TITLE)
      await expect(page).toHaveURL(/q=E2E/)
    }

    await test.step('by the menu', async () => {
      await link(page, 'gallery').click()
      await expect(page).toHaveURL(/gallery/)
      await link(page, 'songs').click()
      await expectSongsAsLeft()
    })
    await test.step('by its shortcut', async () => {
      await link(page, 'gallery').click()
      await expect(page).toHaveURL(/gallery/)
      await page.keyboard.press('Shift+F9')
      await expectSongsAsLeft()
    })
    await test.step('by Back, from a song opened there', async () => {
      await row.click()
      await expect(page.getByTestId('song-actions-menu')).toBeVisible()
      await page.goBack()
      await expectSongsAsLeft()
    })
    await test.step('chapters read on into, past the ones it opened with', async () => {
      await openPath(page, '/bible?book=43&bookName=Ioan&chapter=6')
      const verses = page.locator('[data-verse]')
      await expect(page.locator('[data-verse="71"]')).toBeAttached()
      const opened = await verses.count()
      await verses.first().hover()
      await expect(async () => {
        await page.mouse.wheel(0, 3000)
        expect(await verses.count()).toBeGreaterThan(opened)
      }).toPass()
      await page.waitForTimeout(700)
      const read = await verses.count()
      const place = await verses.nth(read - 60).boundingBox()

      await link(page, 'gallery').click()
      await expect(page).toHaveURL(/gallery/)
      await link(page, 'bible').click()
      await expect(verses).toHaveCount(read)
      await page.waitForTimeout(700)
      expect(await verses.count()).toBe(read)
      expect(await verses.nth(read - 60).boundingBox()).toEqual(place)
    })
    await test.step('a section of the settings', async () => {
      await openPath(page, '/settings/shortcuts')
      await expect(page.getByTestId('settings-panel')).toBeVisible()
      await link(page, 'gallery').click()
      await expect(page).toHaveURL(/gallery/)
      await link(page, 'settings').click()
      await expect(page).toHaveURL(/\/settings\/shortcuts/)
    })
  })

  test('changes not saved wait in the song editor; closing it still asks, and what was thrown away stays away', async ({
    page,
  }) => {
    const title = titleField(page)
    const question = page.getByRole('dialog')
    await page.goto('/songs/new')
    await title.fill('Half a title')

    await link(page, 'bible').click()
    await expect(page).toHaveURL(/\/bible/)
    await expect(question).toHaveCount(0)
    await link(page, 'songs').click()
    await expect(title).toHaveValue('Half a title')

    await page.getByTestId('song-editor-cancel').click()
    await expect(question).toBeVisible()
    await question.getByRole('button', { name: /discard/i }).click()
    await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
    await openPath(page, '/songs/new')
    await expect(title).toHaveValue('')
  })

  test('text not saved is found again from the menu, however busy the computer was when its page was left', async ({
    page,
  }) => {
    const { makeBusy, calmDown } = await canBeBusy(page)
    for (const { id, path, field } of [
      { id: 'songs', path: '/songs/new', field: titleField(page) },
      { id: 'schedules', path: '/schedules/new', field: programName(page) },
    ]) {
      await page.goto('/gallery')
      await expect(link(page, id)).toBeVisible()
      await makeBusy()
      await openPath(page, path)
      await field.fill('Half a title')
      await link(page, 'bible').click()
      await expect(page).toHaveURL(/\/bible/)
      await calmDown()
      await link(page, id).click()
      await expect(field, path).toHaveValue('Half a title')
    }
  })

  test('text not saved is found again also when the page pressed in between is still on its way', async ({
    page,
  }) => {
    // The Bible waits a moment for its books, the song still on screen.
    await page.route('**/api/bible/**', () => {})
    for (const { id, path, field } of [
      { id: 'songs', path: '/songs/new', field: titleField(page) },
      { id: 'schedules', path: '/schedules/new', field: programName(page) },
    ]) {
      await page.goto('/gallery')
      await openPath(page, path)
      await field.fill('Half a title')
      await page.evaluate(async (id) => {
        const press = (page: string) =>
          document
            .querySelector<HTMLElement>(`[data-testid="sidebar-link-${page}"]`)!
            .click()
        press('bible')
        while (location.pathname !== '/bible') {
          await new Promise(requestAnimationFrame)
        }
        press(id)
      }, id)
      await expect(page).toHaveURL(path)
      await expect(field, path).toHaveValue('Half a title')
    }
  })

  test('every letter typed as soon as a page is back stays, however busy the computer is', async ({
    page,
  }) => {
    const { makeBusy, calmDown } = await canBeBusy(page)
    await page.goto('/gallery')
    for (const { path, field } of [
      { path: '/songs/new', field: titleField(page) },
      { path: '/schedules/new', field: programName(page) },
      // Not the field the page puts the cursor in as it starts.
      { path: '/schedules/new', field: page.getByLabel('Description') },
      { path: '/chat', field: page.getByTestId('chat-input') },
      { path: '/bible', field: page.getByTestId('bible-search') },
    ]) {
      await openPath(page, path)
      await field.fill('Half')
      await showPath(page, '/gallery')
      await makeBusy()
      await page.evaluate(() => history.back())
      await field.click()
      // After the word, also where the first press selects it all (the Bible's
      // search). Not End: on a Mac it scrolls the page and leaves the cursor.
      await page.keyboard.press('ArrowRight')
      await page.keyboard.type(' a title')
      await calmDown()
      await expect(field, path).toHaveValue('Half a title')
      await showPath(page, '/gallery')
    }
  })

  test('another person signing in finds no page as the one before left it; text not saved is asked about first', async ({
    page,
    request,
  }) => {
    const name = `E2E Kept ${stamp}`
    const created = await request.post('/api/users', {
      data: { name, permissions: ['songs.view', 'songs.create', 'songs.edit'] },
    })
    expect(created.ok()).toBe(true)
    const { id } = (await created.json()).data.user
    try {
      const kept = page.locator('input[value="A private title"]')
      const menu = page.getByRole('menu')
      const question = page.getByRole('dialog')
      await page.goto('/songs/new')
      await titleField(page).fill('A private title')
      await link(page, 'gallery').click()
      await expect(page).toHaveURL(/gallery/)

      // Nothing not saved is lost without a question.
      await page.getByRole('button', { name: 'Account' }).click()
      for (const leave of [name, 'Sign out']) {
        await menu.getByRole('button', { name: leave }).click()
        await expect(question).toContainText('Unsaved changes')
        await page.keyboard.press('Escape')
        await expect(question).toBeHidden()
        await expect(menu).toBeVisible()
      }
      await closeMenu(page)
      await link(page, 'songs').click()
      await expect(titleField(page)).toHaveValue('A private title')

      await page.getByRole('button', { name: 'Account' }).click()
      await menu.getByRole('button', { name }).click()
      await question.getByRole('button', { name: /discard/i }).click()
      await expect(menu).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Account' })).toContainText(
        name,
      )
      await expect(kept).toHaveCount(0)
      await openPath(page, '/songs/new')
      await expect(titleField(page)).toHaveValue('')
    } finally {
      await request.delete(`/api/users/${id}`)
    }
  })

  test('text that waits for its Save button is asked about, whatever else was sent since; saved text and a search never are', async ({
    page,
    request,
  }) => {
    const asksOnClosing = () =>
      page.evaluate(
        () =>
          !window.dispatchEvent(
            new Event('beforeunload', { cancelable: true }),
          ),
      )
    const leave = async () => {
      await link(page, 'gallery').click()
      await expect(page).toHaveURL(/gallery/)
    }
    const config = '/api/livestream/obs/config'
    const before = (await (await request.get(config)).json()).data
    const putSettingsBack = await rememberAppSettings(request, [
      'songs_ai_search_config',
    ])
    const access = page.getByTestId('obs-settings-access')
    const address = access.getByLabel('OBS address', { exact: true })
    // Also in the songs' titles, so a search for it finds some.
    const typed = String(stamp)
    try {
      await page.goto('/settings/livestream/obs')
      await expect(address).toHaveValue(before.host)
      await page.getByRole('textbox', { name: 'Search settings' }).fill('obs')
      await leave()
      expect(await asksOnClosing()).toBe(false)

      await link(page, 'settings').click()
      await address.fill(typed)
      await letTenMinutesPass(page)
      await leave()
      expect(await asksOnClosing()).toBe(true)

      // Sent by another page, the same words are not this field's save.
      const isSearchKept = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/search-history') && response.ok(),
      )
      await openPath(page, '/songs')
      await page.getByPlaceholder('Search songs…').fill(typed)
      await isSearchKept
      expect(await asksOnClosing()).toBe(true)
      await page.getByRole('button', { name: 'Account' }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: 'Sign out' })
        .click()
      await expect(page.getByRole('dialog')).toContainText('Unsaved changes')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
      await closeMenu(page)

      await link(page, 'settings').click()
      await expect(address).toHaveValue(typed)
      const save = access.getByRole('button', { name: 'Save' })
      await save.click()
      await expect(save).toBeDisabled()
      await expect(address).toHaveValue(typed)
      await leave()
      // Until the server has it, it isn't saved.
      await expect.poll(asksOnClosing).toBe(false)

      // Sent as a setting of its own, JSON inside JSON.
      await openPath(page, '/settings/songs/song-search')
      const model = page.getByPlaceholder('gpt-5.2')
      const saveModel = model.locator(
        'xpath=following::button[normalize-space()="Save"]',
      )
      await model.fill('made-up-model')
      await saveModel.click()
      await expect(saveModel).toHaveCount(0)
      await leave()
      await expect.poll(asksOnClosing).toBe(false)

      // Tried, not saved.
      await openPath(page, '/settings/livestream/hls')
      const storage = page.getByTestId('hls-settings-storage')
      const fields = storage.locator('input[required]')
      await expect(fields).not.toHaveCount(0)
      for (const field of await fields.all()) {
        const isUrl = (await field.getAttribute('type')) === 'url'
        await field.fill(isUrl ? 'http://127.0.0.1:1' : 'mine')
      }
      const isTried = page.waitForResponse('**/api/livestream/hls/test')
      await storage.getByRole('button', { name: 'Test connection' }).click()
      expect((await isTried).ok()).toBe(true)
      await leave()
      expect(await asksOnClosing()).toBe(true)
    } finally {
      const { host, port, autoConnect } = before
      await request.put(config, { data: { host, port, autoConnect } })
      await putSettingsBack()
    }
  })

  test('a dialog left open is open again, with what was typed in it', async ({
    page,
  }) => {
    // Room for the panel's rename button.
    await startWithCollapsedSidebar(page)
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.addInitScript((id) => {
      localStorage.setItem('song-detail:schedules-open', 'true')
      localStorage.setItem('songPage.selectedScheduleId', String(id))
    }, programId)
    await page.goto('/gallery')
    await openPath(page, `/songs/${songIds[1]}`)
    await page.getByTestId('schedule-rename').click()
    const dialog = page.getByTestId('rename-schedule-modal')
    const name = dialog.getByTestId('rename-schedule-input')
    await name.fill('Another name')

    await page.goBack()
    await expect(page).toHaveURL(/gallery/)
    await expect(dialog).toHaveCount(0)
    await page.goForward()
    // It opens as the page starts to run, right after its first paint.
    await expect(
      page.locator('dialog:modal').getByTestId('rename-schedule-input'),
    ).toHaveValue('Another name')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('what is written in a program waits in its pop-ups and its title, to be gone on with', async ({
    page,
  }) => {
    const program = `/schedules/${programId}`
    const awayAndBack = async () => {
      await page.goBack()
      await expect(page.getByTestId('schedule-add-item')).toHaveCount(0)
      await page.goForward()
      await expect(page.getByTestId('schedule-add-item')).toBeVisible()
    }
    const open = page.locator('dialog:modal')
    await page.goto('/gallery')
    await openPath(page, program)

    await test.step('an announcement', async () => {
      await page.getByTestId('schedule-add-item').click()
      await page.getByTestId('add-schedule-item-announcement').click()
      const text = open
        .getByTestId('insert-slide-content')
        .locator('[contenteditable]')
      await text.click()
      await page.keyboard.type('Youth meeting')
      await awayAndBack()
      await expect(text).toHaveText('Youth meeting')
      await text.click()
      await page.keyboard.press('ControlOrMeta+End')
      await page.keyboard.type(' on Friday')
      await expect(text).toHaveText('Youth meeting on Friday')
      await open.getByRole('button', { name: 'Cancel' }).click()
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(0)
    })
    await test.step('a song’s key', async () => {
      await page.getByTestId('schedule-item-key-line').first().click()
      const key = open.getByTestId('key-line-input')
      await key.fill('Sol major')
      await awayAndBack()
      await expect(key).toHaveValue('Sol major')
      await page.keyboard.press('Escape')
      await expect(open).toHaveCount(0)
      // The page scrolls again.
      await expect(page.locator('body')).not.toHaveCSS('position', 'fixed')
    })
    await test.step('the program’s new name', async () => {
      await page.getByTestId('schedule-title-edit').click()
      const name = page.getByTestId('schedule-title-input')
      await name.fill('Half')
      await awayAndBack()
      // Nothing selects it again, for the next letter to replace it all, as
      // the page starts right after its first paint.
      await page.waitForTimeout(500)
      await page.keyboard.type('x')
      await expect(name).toHaveValue(/^Half/)
      await name.fill('Half')
      await page.keyboard.press('End')
      await page.keyboard.type(' a name')
      await expect(name).toHaveValue('Half a name')
      await page.keyboard.press('Escape')
    })
  })

  test('a pop-up takes the cursor as it opens, and not again when its page is back', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/schedules', {
      data: {
        title: `${TITLE} by itself`,
        automation: { autoplaySeconds: 10, autoplayByText: false },
      },
    })
    const id: number = (await created.json()).data.id
    await request.post(`/api/schedules/${id}/items`, {
      data: { songId: songIds[0] },
    })
    try {
      await page.goto('/gallery')
      await openPath(page, `/schedules/${id}`)
      await page.getByTestId('schedule-item-advance').click()
      const seconds = page.getByTestId('schedule-item-advance-input')
      await expect(seconds).toBeFocused()
      await page.keyboard.type('7')
      await expect(seconds).toHaveValue('107')

      await page.goBack()
      await expect(page).toHaveURL(/gallery/)
      await expect(seconds).toHaveCount(0)
      const focused = await page.evaluateHandle(() => {
        const taken: string[] = []
        document.addEventListener('focusin', (event) =>
          taken.push((event.target as Element).outerHTML),
        )
        return taken
      })
      await page.goForward()
      await expect(seconds).toHaveValue('107')
      // It answers Escape once its page runs again.
      await expect(async () => {
        await page.keyboard.press('Escape')
        await expect(seconds).toHaveCount(0, { timeout: 500 })
      }).toPass()
      expect(await focused.jsonValue()).toEqual([])
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })

  test('a website page is as it was left, and plays nothing meanwhile', async ({
    page,
  }) => {
    const id = `custom_e2e_kept_${stamp}`
    const url = 'https://site.e2e.test/'
    await page.route(
      '**/api/settings/app_settings/sidebar_configuration',
      async (route) => {
        const response = await route.fetch()
        const body = await response.json()
        const value = withPage(body.data.value, inAppPage(id, 'Site', url))
        await route.fulfill({
          response,
          json: { ...body, data: { ...body.data, value } },
        })
      },
    )
    await page.route(url, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<input><button onclick="
          sound = new AudioContext()
          const tone = sound.createOscillator()
          tone.connect(sound.destination)
          tone.start()">Play</button>`,
      }),
    )
    await page.goto('/songs')
    const site = page.frameLocator('iframe[title="Site"]')
    const sound = () =>
      page
        .frame({ url })
        ?.evaluate(
          () => (window as unknown as { sound: AudioContext }).sound.state,
        )

    await link(page, id).click()
    await site.locator('input').fill('Half a word')
    await site.getByRole('button', { name: 'Play' }).click()
    await expect.poll(sound).toBe('running')
    await link(page, 'songs').click()
    await expect.poll(sound).toBe('interrupted')
    await link(page, id).click()
    await expect(site.locator('input')).toHaveValue('Half a word')
    await expect.poll(sound).toBe('running')

    // A browser that can't keep it silent closes it, and it loads again.
    await page.evaluate(() =>
      Object.defineProperty(document, 'featurePolicy', { value: undefined }),
    )
    await link(page, 'songs').click()
    await expect.poll(() => page.frame({ url })).toBeNull()
    await link(page, id).click()
    await expect(site.locator('input')).toHaveValue('')
  })

  test('a fader held while its page is left is let go: back on it, only a new press moves it', async ({
    page,
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    const level = async () => {
      const { data } = await (await request.get('/api/mixing/state')).json()
      return data.channels.find(({ id }: { id: string }) => id === 'ch/13')
        .level as number
    }
    try {
      await page.goto('/songs')
      await openPath(page, '/mixing')
      const fader = page.getByTestId('mixing-strip-ch/13-fader')
      await expect(fader).toHaveAttribute('role', 'slider')
      const before = await level()
      // Hovered: in view, and still where it stays.
      await fader.hover()
      const box = await fader.boundingBox()
      if (!box) throw new Error('the fader has no size')
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      await page.mouse.down()
      await page.mouse.move(x, y + 20, { steps: 5 })
      await expect.poll(level).toBeLessThan(before)
      await page.goBack()
      await expect(page).toHaveURL(/songs/)
      await page.mouse.up()

      await page.goForward()
      await expect(fader).toBeVisible()
      await expect(page.getByTestId('mixing-drag-readout')).toHaveCount(0)
      const left = await level()
      await page.mouse.move(x, y + 60, { steps: 5 })
      // Nothing may move: the time a held fader takes to reach the mixer.
      await page.waitForTimeout(500)
      expect(await level()).toBe(left)
    } finally {
      await resetPracticeMixer(request)
    }
  })

  test('a piece of a slide held while its page is left stays where it was dragged', async ({
    page,
    request,
  }) => {
    const screens = (await (await request.get('/api/screens')).json()).data
    const { id } = screens.find((s: { type: string }) => s.type === 'primary')
    await page.goto('/songs')
    await openPath(page, `/settings/screens?screen=${id}`)
    await page
      .locator(`[data-testid="screen-card"][data-screen-id="${id}"]`)
      .getByRole('button', { name: 'Edit' })
      .first()
      .click()
    const piece = page.getByTestId('screen-editor-canvas-mainText')
    await piece.hover()
    const place = async () => {
      const box = await piece.boundingBox()
      return [Math.round(box?.x ?? 0), Math.round(box?.y ?? 0)]
    }
    const opened = await place()
    const at = await piece.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    })
    await page.mouse.down()
    await page.mouse.move(at.x + 15, at.y + 15, { steps: 5 })
    const dragged = await place()
    expect(dragged).not.toEqual(opened)
    await openPath(page, '/songs')
    await expect(page.getByTestId('songs-search')).toBeVisible()
    await page.mouse.up()

    await page.goBack()
    await expect(piece).toBeVisible()
    await page.mouse.move(at.x + 60, at.y - 20, { steps: 5 })
    expect(await place()).toEqual(dragged)
  })

  test('what changed meanwhile is there on return, and what changes next', async ({
    page,
    request,
  }) => {
    const songId = songIds.at(-1)!
    await page.goto(`/songs/${songId}`)
    const heading = page.getByTestId('page-title')
    await expect(heading).toHaveText(songTitle(40))
    await link(page, 'gallery').click()
    await expect(page).toHaveURL(/gallery/)
    const rename = async (title: string) => {
      const saved = await request.post('/api/songs', {
        data: { id: songId, title },
      })
      expect(saved.ok()).toBe(true)
    }
    await rename(`${songTitle(40)} renamed`)
    await link(page, 'songs').click()
    await expect(heading).toHaveText(`${songTitle(40)} renamed`)
    // And it is at work again: it follows what changes from now on.
    await rename(`${songTitle(40)} once more`)
    await expect(heading).toHaveText(`${songTitle(40)} once more`)
  })

  test('the live picture is never an old one on return', async ({
    page,
    request,
  }) => {
    const slide = (n: number) => `${songTitle(1)} ${n}`
    const present = async (slideIndex: number) => {
      const shown = await request.post('/api/presentation/temporary-song', {
        data: { songId: songIds[0], slideIndex },
      })
      expect(shown.ok()).toBe(true)
    }
    const preview = page.getByTestId('live-preview')
    await present(0)
    await page.goto('/songs')
    await link(page, 'present').click()
    await expect(preview).toContainText(slide(1))
    await link(page, 'gallery').click()
    await expect(preview).toHaveCount(0)
    await present(1)

    // Every frame from the click until the slide that is live now shows.
    const pictures = await page.evaluate(
      ([now]) =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = []
          const look = () => {
            const picture = document.querySelector<HTMLElement>(
              '[data-testid="live-preview"]',
            )
            const text = picture?.checkVisibility() && picture.textContent
            if (text) seen.push(text)
            if (text && text.includes(now)) resolve(seen)
            else requestAnimationFrame(look)
          }
          requestAnimationFrame(look)
          document
            .querySelector<HTMLElement>('[data-testid="sidebar-link-present"]')!
            .click()
        }),
      [slide(2)] as const,
    )
    expect(pictures.filter((text) => text.includes(slide(1)))).toEqual([])
    await request.post('/api/presentation/clear-temporary')
  })

  test('answering an agent from another page opens its own chat', async ({
    page,
  }) => {
    const agent = (
      id: string,
      label: string,
      waiting: WaitingPrompt | null,
    ): TerminalInfo => ({
      id,
      agent: 'claude-code',
      label,
      sessionDir: `/tmp/${id}`,
      createdAt: stamp,
      cols: 80,
      rows: 24,
      running: true,
      exitCode: null,
      error: null,
      viewers: 0,
      mode: 'conversation',
      busy: false,
      waiting,
      review: false,
      thinking: 'high',
      resumes: true,
    })
    const question: WaitingPrompt = {
      requestId: 'e2e-kept',
      kind: 'question',
      text: 'Is the console on?',
      context: null,
    }
    // Real agents cost money: the server's list of them is written here.
    await page.route('**/api/mixing/terminals', (route) =>
      route.fulfill({
        json: {
          data: {
            terminals: [
              agent('e2e-first', 'First agent', null),
              agent('e2e-second', 'Second agent', question),
            ],
            canRun: true,
            otherDevices: false,
            canChangeSettings: true,
          },
        },
      }),
    )
    const chat = (name: string) =>
      page.getByTestId('mixing-terminal-sessions').getByRole('tab', { name })
    await page.goto('/mixing?view=agents')
    await chat('First agent').click()
    await expect(chat('First agent')).toHaveAttribute('aria-selected', 'true')
    await link(page, 'songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await page.getByTestId('mixing-agent-waiting-answer').click()
    await expect(page).toHaveURL(/view=agents/)
    await expect(chat('Second agent')).toHaveAttribute('aria-selected', 'true')
  })

  test('a list opened or folded in Settings is as it was left', async ({
    page,
  }) => {
    const arrow = (id: string) =>
      page.getByTestId(`settings-subpages-toggle-${id}`)
    await page.goto('/settings/songs/get-songs')
    await arrow('songs').click()
    await arrow('bible').click()
    await expect(arrow('songs')).toHaveAttribute('aria-expanded', 'false')
    await expect(arrow('bible')).toHaveAttribute('aria-expanded', 'true')

    await link(page, 'gallery').click()
    await expect(arrow('bible')).toHaveCount(0)
    await link(page, 'settings').click()
    await expect(page).toHaveURL(/get-songs/)
    // Once the page runs again, not only in its first paint.
    await page.evaluate(
      () => new Promise((done) => requestIdleCallback(() => done(null))),
    )
    await expect(arrow('songs')).toHaveAttribute('aria-expanded', 'false')
    await expect(arrow('bible')).toHaveAttribute('aria-expanded', 'true')
  })

  test('words typed right before Back are still in the song text', async ({
    page,
  }) => {
    await page.goto('/gallery')
    await openPath(page, `/songs/${songIds[2]}?edit=text`)
    const text = page.getByRole('textbox', { name: 'Song text' })
    await text.click()
    await page.keyboard.press('ControlOrMeta+End')
    // Typed and left in one go, before the editor reads the text.
    await text.evaluate((area: HTMLTextAreaElement) => {
      area.value += ' last words'
      area.dispatchEvent(new InputEvent('input', { bubbles: true }))
      history.back()
    })
    await expect(page).toHaveURL(/gallery/)
    await page.goForward()
    await expect(text).toHaveValue(/last words$/)
  })

  test('a list scrolled on from the live slide or the chosen row stays there', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const songId = await createSong(request, `${TITLE} long`, 30)
    const program = await request.post('/api/schedules', {
      data: { title: `${TITLE} long` },
    })
    const longProgramId = (await program.json()).data.id
    await request.post(`/api/schedules/${longProgramId}/items`, {
      data: { songId },
    })
    const stays = (over: Locator, section: string) =>
      expectStaysScrolled(
        page,
        async () => {
          await over.hover()
          await page.mouse.wheel(0, 700)
        },
        () => link(page, 'gallery').click(),
        () => link(page, section).click(),
      )
    try {
      await test.step('a song with a slide live', async () => {
        await request.post('/api/presentation/temporary-song', {
          data: { songId, slideIndex: 2 },
        })
        await page.goto(`/songs/${songId}`)
        const slide = page.locator('main').getByText(`${TITLE} long 3`).first()
        await expect(slide).toBeVisible()
        await stays(slide, 'songs')
        await request.post('/api/presentation/clear-temporary')
      })
      await test.step('a program with a slide live', async () => {
        await openPath(page, `/schedules/${longProgramId}`)
        const slide = page.getByTestId('schedule-sub-item-2')
        const item = page.locator('main').getByText(`${TITLE} long`)
        await expect(item.first()).toBeVisible()
        if (!(await slide.isVisible())) await item.nth(1).click()
        await slide.click()
        await expect(slide).toHaveClass(/ring-live/)
        await stays(slide, 'schedules')
        await request.post('/api/presentation/clear-temporary')
      })
      await test.step('a search with a result chosen by the arrows', async () => {
        await openPath(page, '/songs')
        const search = page.getByTestId('songs-search')
        await search.fill(TITLE)
        const card = page.getByTestId('song-card').first()
        await expect(card).toContainText(TITLE)
        await expect(page).toHaveURL(/q=E2E/)
        await expect(async () => {
          await search.press('ArrowDown')
          await expect(card).toHaveClass(/bg-selected/, { timeout: 200 })
        }).toPass()
        await stays(card, 'songs')
      })
    } finally {
      await request.post('/api/presentation/clear-temporary')
      await request.delete(`/api/schedules/${longProgramId}`)
      await request.delete(`/api/songs/${songId}`)
    }
  })

  test('a search left long ago keeps its list while it is asked again, and its key brings it back too', async ({
    page,
  }) => {
    await page.goto('/songs')
    const search = page.getByTestId('songs-search')
    const card = page.getByTestId('song-card').first()
    const scroll = async () => {
      await page.mouse.move(500, 600)
      await page.mouse.wheel(0, 700)
    }
    await search.fill(TITLE)
    await expect(card).toContainText(TITLE)
    await expect(page).toHaveURL(/q=E2E/)

    let answer = () => {}
    let asked = 0
    await test.step('by the menu, ten minutes later, the answer still on its way', async () => {
      const held = new Promise<void>((resolve) => {
        answer = resolve
      })
      await page.route(/\/api\/songs\/search/, async (route) => {
        asked++
        await held
        await route.continue()
      })
      await expectStaysScrolled(
        page,
        scroll,
        async () => {
          await link(page, 'gallery').click()
          await letTenMinutesPass(page)
        },
        () => link(page, 'songs').click(),
      )
      expect(asked, 'asked again').toBeGreaterThan(0)
      const left = await places(page)
      const answered = page.waitForResponse(/\/api\/songs\/search/)
      answer()
      await (await answered).finished()
      await expect(card).toBeAttached()
      expect(await places(page)).toEqual(left)
    })
    await test.step('by F5, ready for the next search', async () => {
      await expectStaysScrolled(
        page,
        scroll,
        () => link(page, 'bible').click(),
        () => page.keyboard.press('F5'),
      )
      await expect(search).toHaveValue(TITLE)
      await expect(search).toBeFocused()
    })
  })

  test('a hidden page asks for nothing and answers no key', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000)
    /** What the app asks for in a minute, the gallery shown. */
    const askedInAMinute = async () => {
      const asked = new Set<string>()
      const note = (sent: { url: () => string }) => {
        const { pathname } = new URL(sent.url())
        if (pathname.startsWith('/api/')) asked.add(pathname)
      }
      await page.waitForTimeout(1000)
      page.on('request', note)
      for (let part = 0; part < 6; part++) {
        await page.clock.runFor(10_000)
        await page.waitForTimeout(150)
      }
      page.off('request', note)
      return asked
    }
    await page.clock.install()
    await page.goto('/gallery')
    const alone = await askedInAMinute()

    for (const id of PAGES) {
      await link(page, id).click()
      await page.waitForTimeout(500)
    }
    await request.post('/api/presentation/temporary-song', {
      data: { songId: songIds[0], slideIndex: 0 },
    })
    await link(page, 'gallery').click()
    await expect(page).toHaveURL(/gallery/)
    const afterAll = await askedInAMinute()
    expect([...afterAll].filter((path) => !alone.has(path))).toEqual([])

    // On any page the arrow moves the live slide, by one: the song, chapter
    // and program behind don't answer it too. Mixing's 3 opens no view of it.
    const url = page.url()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('3')
    const liveSlide = async () =>
      (await presentation(request)).temporaryContent?.data.currentSlideIndex
    await expect.poll(liveSlide).toBe(1)
    await page.waitForTimeout(300)
    expect(await liveSlide()).toBe(1)
    expect(page.url()).toBe(url)
  })

  test('thirty songs opened one after another keep one page of them', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await page.goto('/songs')
    await page.evaluate(() => Object.assign(window, { __opened: [] }))
    for (const id of songIds.slice(0, 30)) {
      await openPath(page, `/songs/${id}`)
      await expect(page.getByTestId('song-actions-menu')).toBeVisible()
      // No handle of the page's: one would keep it in memory by itself.
      await page.evaluate(
        `window.__opened.push(new WeakRef((${String(shownBox)})()))`,
      )
      await openPath(page, '/songs')
      await expect(page.getByTestId('songs-search')).toBeVisible()
    }
    const cdp = await page.context().newCDPSession(page)
    const inMemory = async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      return page.evaluate<number>(
        'window.__opened.filter((box) => box.deref()).length',
      )
    }
    // The one left last, and the one before it until React draws again.
    await expect.poll(inMemory).toBeLessThanOrEqual(2)
  })

  test('memory is level after every page was seen again and again', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const held = async () => {
      for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage')
      const { metrics } = await cdp.send('Performance.getMetrics')
      const of = (name: string) => metrics.find((m) => m.name === name)!.value
      return { nodes: of('Nodes'), listeners: of('JSEventListeners') }
    }
    const seeEveryPage = async () => {
      for (const id of PAGES) {
        await link(page, id).click()
        await page.waitForTimeout(200)
      }
    }
    await page.goto('/songs')
    await seeEveryPage()
    await seeEveryPage()
    const before = await held()
    for (let round = 0; round < 6; round++) await seeEveryPage()
    const after = await held()
    test.info().annotations.push({
      type: 'memory',
      description: `${before.nodes} → ${after.nodes} nodes, ${before.listeners} → ${after.listeners} listeners`,
    })
    expect(after.nodes).toBeLessThan(before.nodes * 1.03)
    expect(after.listeners).toBeLessThan(before.listeners * 1.03)
  })
})

test.describe('on a phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test('a page back has one top bar, its own, from its first frame', async ({
    page,
  }) => {
    await page.goto('/songs')
    const bar = page.getByTestId('page-header')
    await expect(bar).toContainText('Songs')
    await openPath(page, '/gallery')
    await expect(bar).toContainText('Gallery')
    // Every frame until long after the page runs again.
    const bars = await page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen = new Set<string>()
          history.pushState({}, '', '/songs')
          const until = performance.now() + 700
          const look = () => {
            const shown = document.querySelectorAll('[data-testid=page-header]')
            seen.add(
              [...shown]
                .map((el) => el.querySelector('h1')?.textContent ?? 'no title')
                .join(' and '),
            )
            if (performance.now() < until) requestAnimationFrame(look)
            else resolve([...seen])
          }
          requestAnimationFrame(look)
        }),
    )
    expect(bars.filter((title) => title !== 'Gallery')).toEqual(['Songs'])
  })

  test('a page scrolled past its tabs stays there', async ({
    page,
    request,
  }) => {
    const stays = (path: string) =>
      expectStaysScrolled(
        page,
        () =>
          page
            .locator('[data-page-scroll]')
            .evaluate((area) => area.scrollTo(0, area.scrollHeight)),
        () => openPath(page, '/gallery'),
        () => openPath(page, path),
      )
    await test.step('Automations', async () => {
      await page.goto('/automations')
      await expect(page.getByRole('tablist').first()).toBeVisible()
      await stays('/automations')
    })
    await test.step('Mixing, with its tools in the bar', async () => {
      await connectFreshPracticeMixer(request)
      try {
        // The faders fill a phone's screen: a short one scrolls to them whole.
        await page.setViewportSize({ width: 390, height: 520 })
        await page.goto('/mixing')
        await expect(page.getByTestId('mixing-strip-tabs')).toBeVisible()
        await stays('/mixing')
      } finally {
        await resetPracticeMixer(request)
      }
    })
  })

  test('the last four pages are kept, and those with text not saved', async ({
    page,
  }) => {
    await page.goto('/schedules/new')
    await programName(page).fill('Half a name')
    await letTenMinutesPass(page)
    await openPath(page, '/songs/new')
    const title = titleField(page)
    await title.fill('Half a title')

    const others = ['/chat', '/music', '/gallery', '/automations', '/song-key']
    for (const path of others) {
      await showPath(page, path)
      await markPage(page, path)
    }
    await test.step('each of the last four is as it was: the text not saved takes none of their places', async () => {
      for (const path of ['/automations', '/gallery', '/music']) {
        await openPath(page, path)
        await expect
          .poll(() => isKept(page, path), { message: path })
          .toBe(true)
      }
    })
    await test.step('the first one was let go, and opens again', async () => {
      await openPath(page, '/chat')
      await expect(page.getByTestId('chat-input')).toBeVisible()
      expect(await isKept(page, '/chat')).toBe(false)
    })
    await test.step('the text not saved is still there', async () => {
      await openPath(page, '/songs/new')
      await expect(title).toHaveValue('Half a title')
      await openPath(page, '/schedules/new')
      await expect(programName(page)).toHaveValue('Half a name')
    })
  })
})
