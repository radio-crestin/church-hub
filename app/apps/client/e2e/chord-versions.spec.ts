import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'

/**
 * Each user keeps their own chord versions of a song, several per song, and
 * the version they last picked (T-322): their previews show their pick, the
 * screens show the presenter's. Only a version's owner changes it; a song
 * editor can make one the song's default, which its history records.
 */

const SLIDE = '<p>Holy holy holy Lord</p>'
/** The song's own chords, an admin's version and another user's. */
const DEFAULT_CHORD = 'G'
const ADMIN_CHORD = 'D'
const MUSICIAN_CHORD = 'Am'

const chordsOf = (chord: string) => [{ wordIndex: 0, chord }]

let songId = 0
let slideId = 0
let musicianId = 0

/** Shows the screen with chords on, to this page alone. */
async function serveWithChords(page: Page, screenId: number) {
  await page.route(`**/api/screens/${screenId}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    body.data.showChords = true
    await route.fulfill({ response, json: body })
  })
}

async function previewScreenId(request: APIRequestContext) {
  const { data } = await (await request.get('/api/screens')).json()
  const screen =
    data.find((s: { isPreviewScreen: boolean }) => s.isPreviewScreen) ??
    data.find((s: { type: string }) => s.type === 'primary')
  return screen.id as number
}

async function present(request: APIRequestContext) {
  const response = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  expect(response.ok()).toBe(true)
}

async function createVersion(
  request: APIRequestContext,
  name: string,
  chord: string,
) {
  const response = await request.post(`/api/songs/${songId}/chord-versions`, {
    data: { name, chordsBySlideId: { [slideId]: chordsOf(chord) } },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function choose(request: APIRequestContext, id: number | null) {
  const response = await request.put(`/api/songs/${songId}/chord-choice`, {
    data: { chordVersionId: id },
  })
  expect(response.ok()).toBe(true)
}

/** The chord drawn over the first word in this preview or screen. */
function shownChord(page: Page, within?: string) {
  const root = within ? page.getByTestId(within) : page
  return root.getByTestId('chorded-text').last().locator('[data-chord]').first()
}

/** The song page, its preview drawing chords. */
async function openSong(page: Page, request: APIRequestContext) {
  await serveWithChords(page, await previewScreenId(request))
  await setAppLanguage(page, 'en')
  await page.goto(`/songs/${songId}`)
  await expect(page.getByTestId('chord-version-picker')).toBeVisible({
    timeout: 15000,
  })
}

/** A musician who sees songs and the preview, signed in on their own. */
async function musicianPage(browser: Browser) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 900 },
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId: musicianId },
  })
  expect(login.ok()).toBe(true)
  return { context, page: await context.newPage() }
}

test.describe('Chord versions', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Chord versions ${Date.now()}`,
        slides: [
          { content: SLIDE, chords: chordsOf(DEFAULT_CHORD), sortOrder: 0 },
        ],
      },
    })
    expect(song.status()).toBe(201)
    const created = (await song.json()).data
    songId = created.id
    slideId = created.slides[0].id
    const user = await request.post('/api/users', {
      data: {
        name: `E2E Musician ${Date.now()}`,
        permissions: ['songs.view', 'control_room.view', 'displays.view'],
      },
    })
    expect(user.ok()).toBe(true)
    musicianId = (await user.json()).data.user.id
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop')
    if (songId) await request.delete(`/api/songs/${songId}`)
    if (musicianId) await request.delete(`/api/users/${musicianId}`)
  })

  test('two users pick different versions and each preview shows its own', async ({
    page,
    request,
    browser,
  }) => {
    await openSong(page, request)
    // The admin makes a version from the chip; it becomes their pick.
    await page.getByTestId('chord-version-picker').click()
    await page.getByTestId('chord-version-new').click()
    await page.getByTestId('chord-version-name-input').fill('Capo 2')
    await page
      .getByTestId('chord-version-name-dialog')
      .getByRole('button', { name: 'Create' })
      .click()
    await expect(page.getByTestId('chord-version-picker')).toHaveAccessibleName(
      'Chords: Capo 2',
    )
    const { data } = await (
      await request.get(`/api/songs/${songId}/chord-versions`)
    ).json()
    const adminVersion = data.versions[0].id as number
    expect(data.chordVersionId).toBe(adminVersion)
    // The menu works from the keyboard: it opens on the pick, the arrows
    // move between its rows, and Escape closes it.
    await page.getByTestId('chord-version-picker').focus()
    await page.keyboard.press('Enter')
    await expect(
      page.getByTestId(`chord-version-option-${adminVersion}`),
    ).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(page.getByTestId('chord-version-option-default')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    // It started from the song's chords; its owner changes them.
    expect(data.versions[0].chordsBySlideId[slideId]).toEqual(
      chordsOf(DEFAULT_CHORD),
    )
    const patch = await request.patch(`/api/chord-versions/${adminVersion}`, {
      data: { chordsBySlideId: { [slideId]: chordsOf(ADMIN_CHORD) } },
    })
    expect(patch.ok()).toBe(true)

    // The musician makes their own and picks it.
    const musician = await musicianPage(browser)
    await createVersion(musician.context.request, 'Simple', MUSICIAN_CHORD)
    await openSong(musician.page, request)
    await expect(
      musician.page.getByTestId('chord-version-picker'),
    ).toHaveAccessibleName('Chords: Simple')

    await present(request)
    // Each preview shows the chords its viewer picked.
    await expect(shownChord(page, 'live-preview')).toHaveText(ADMIN_CHORD, {
      timeout: 15000,
    })
    await expect(shownChord(musician.page, 'live-preview')).toHaveText(
      MUSICIAN_CHORD,
      { timeout: 15000 },
    )

    // Their pick is remembered: the musician goes back to the default and
    // finds it so after a reload, while the admin's preview keeps theirs.
    await musician.page.getByTestId('chord-version-picker').click()
    await musician.page.getByTestId('chord-version-option-default').click()
    await expect(shownChord(musician.page, 'live-preview')).toHaveText(
      DEFAULT_CHORD,
    )
    await musician.page.reload()
    await expect(
      musician.page.getByTestId('chord-version-picker'),
    ).toHaveAccessibleName('Chords: Default chords', { timeout: 15000 })
    await expect(shownChord(musician.page, 'live-preview')).toHaveText(
      DEFAULT_CHORD,
      { timeout: 15000 },
    )
    await expect(shownChord(page, 'live-preview')).toHaveText(ADMIN_CHORD)
    await musician.context.close()
  })

  test("the projector follows the presenter's pick", async ({
    page,
    request,
    browser,
  }) => {
    const { data: screens } = await (await request.get('/api/screens')).json()
    const projector = screens.find(
      (s: { type: string }) => s.type === 'primary',
    )
    await serveWithChords(page, projector.id)
    await setAppLanguage(page, 'en')
    await present(request)
    await page.goto(`/screen/${projector.id}`)
    await expect(shownChord(page)).toHaveText(ADMIN_CHORD, { timeout: 15000 })

    // Another user's pick leaves the screens alone.
    const musician = await musicianPage(browser)
    const { data } = await (
      await musician.context.request.get(`/api/songs/${songId}/chord-versions`)
    ).json()
    const simple = data.versions.find(
      (v: { name: string }) => v.name === 'Simple',
    )
    await choose(musician.context.request, simple.id)
    await page.waitForTimeout(1000)
    await expect(shownChord(page)).toHaveText(ADMIN_CHORD)
    await musician.context.close()

    // The presenter's own does, at once.
    await choose(request, null)
    await expect(shownChord(page)).toHaveText(DEFAULT_CHORD)
    const { data: mine } = await (
      await request.get(`/api/songs/${songId}/chord-versions`)
    ).json()
    await choose(request, mine.versions[0].id)
    await expect(shownChord(page)).toHaveText(ADMIN_CHORD)
  })

  test('only its owner edits or deletes a version', async ({
    page,
    request,
    browser,
  }) => {
    const { data } = await (
      await request.get(`/api/songs/${songId}/chord-versions`)
    ).json()
    const capo = data.versions.find(
      (v: { name: string }) => v.name === 'Capo 2',
    )

    // The musician sees the admin's version and may pick it, not change it.
    const musician = await musicianPage(browser)
    const api = musician.context.request
    expect(
      (
        await api.patch(`/api/chord-versions/${capo.id}`, {
          data: { name: 'Mine now' },
        })
      ).status(),
    ).toBe(403)
    expect((await api.delete(`/api/chord-versions/${capo.id}`)).status()).toBe(
      403,
    )
    await choose(api, capo.id)
    await openSong(musician.page, request)
    await musician.page.getByTestId('chord-version-picker').click()
    await expect(
      musician.page.getByTestId(`chord-version-option-${capo.id}`),
    ).toContainText('by')
    await expect(musician.page.getByTestId('chord-version-edit')).toHaveCount(0)
    await expect(musician.page.getByTestId('chord-version-delete')).toHaveCount(
      0,
    )
    await expect(
      musician.page.getByTestId('chord-version-make-default'),
    ).toHaveCount(0)
    await musician.context.close()

    // Its owner renames it, edits its chords in the chord editor, deletes it.
    await openSong(page, request)
    await page.getByTestId('chord-version-picker').click()
    await page.getByTestId('chord-version-rename').click()
    await page.getByTestId('chord-version-name-input').fill('Capo 3')
    await page
      .getByTestId('chord-version-name-dialog')
      .getByRole('button', { name: 'Save' })
      .click()
    await expect(page.getByTestId('chord-version-picker')).toHaveAccessibleName(
      'Chords: Capo 3',
    )

    await page.getByTestId('chord-version-picker').click()
    await page.getByTestId('chord-version-edit').click()
    const editor = page.getByTestId('chord-version-editor')
    await expect(editor.getByTestId('slide-chord')).toHaveText([ADMIN_CHORD])
    // A tap on the chord opens its picker, which takes it off.
    await editor.getByTestId('slide-chord').first().click()
    await editor.getByTestId('slide-chord-remove').click()
    await expect(editor.getByTestId('slide-chord')).toHaveCount(0)
    await editor.getByTestId('chord-version-editor-done').click()
    await expect
      .poll(async () => {
        const { data: after } = await (
          await request.get(`/api/songs/${songId}/chord-versions`)
        ).json()
        return after.versions.find((v: { id: number }) => v.id === capo.id)
          .chordsBySlideId[slideId]
      })
      .toBeNull()

    await page.getByTestId('chord-version-picker').click()
    await page.getByTestId('chord-version-delete').click()
    await page
      .getByTestId('chord-version-delete-dialog')
      .getByRole('button', { name: 'Delete' })
      .click()
    await expect(page.getByTestId('chord-version-picker')).toHaveAccessibleName(
      'Chords: Default chords',
    )
    const { data: left } = await (
      await request.get(`/api/songs/${songId}/chord-versions`)
    ).json()
    expect(left.versions.map((v: { name: string }) => v.name)).toEqual([
      'Simple',
    ])
  })

  test("the chords' menu is never cut off, even over a short preview", async ({
    page,
    request,
  }) => {
    // Too short for the menu to fit on either side of its button.
    await page.setViewportSize({ width: 1024, height: 480 })
    await openSong(page, request)
    const picker = page.getByTestId('chord-version-picker')
    // An icon: the name it says is not written on it.
    await expect(picker).toHaveText('')
    await picker.click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeInViewport({ ratio: 1 })
    // Each corner is the menu itself: no panel clips it or draws over it.
    const cornersShown = await menu.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const inset = 8
      return [box.left + inset, box.right - inset].flatMap((x) =>
        [box.top + inset, box.bottom - inset].map((y) =>
          element.contains(document.elementFromPoint(x, y)),
        ),
      )
    })
    expect(cornersShown).toEqual([true, true, true, true])
    // Its last row is reached by scrolling inside it.
    await page.keyboard.press('End')
    await expect(menu.getByRole('menuitem').last()).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(picker).toBeFocused()
  })

  test('making a version the default shows in song history', async ({
    page,
    request,
  }) => {
    const { data } = await (
      await request.get(`/api/songs/${songId}/chord-versions`)
    ).json()
    const simple = data.versions[0]
    await choose(request, simple.id)
    await openSong(page, request)
    await page.getByTestId('chord-version-picker').click()
    await page.getByTestId('chord-version-make-default').click()
    await page
      .getByTestId('chord-version-make-default-dialog')
      .getByRole('button', { name: 'Make default' })
      .click()

    await expect
      .poll(async () => {
        const song = await (await request.get(`/api/songs/${songId}`)).json()
        return song.data.slides[0].chords
      })
      .toEqual(chordsOf(MUSICIAN_CHORD))
    const history = await (
      await request.get(`/api/songs/${songId}/history`)
    ).json()
    expect(history.data[0].kind).toBe('chords_default')

    await selectAction(page, 'song-actions-menu', 'song-history')
    await expect(page.getByTestId('song-history-entry').first()).toContainText(
      'Made a chord version the default',
    )
  })
  test("the song editor's chords are the user's own version when that is their pick", async ({
    page,
    request,
  }) => {
    const { data: song } = await (
      await request.get(`/api/songs/${songId}`)
    ).json()
    const songChords = song.slides[0].chords
    const own = await createVersion(request, 'Mine', 'E')
    await choose(request, own)

    await openSong(page, request)
    await page.getByTestId('song-edit').click()
    await page.getByTestId('song-editor-mode-text').click()
    await page.getByTestId('song-text-chords-toggle').click()
    const view = page.getByTestId('song-chords-view')
    await expect(view.getByTestId('chord-version-editing-note')).toContainText(
      'Mine',
    )
    await expect(view.getByTestId('slide-chord')).toHaveText(['E'])

    // Taking the chord off changes the version at once, not the song.
    await view
      .getByTestId('slide-chord-word')
      .filter({ has: page.getByText('Holy', { exact: true }) })
      .first()
      .click()
    await page.getByTestId('slide-chord-remove').click()
    await expect(view.getByTestId('slide-chord')).toHaveCount(0)
    await expect
      .poll(async () => {
        const { data } = await (
          await request.get(`/api/songs/${songId}/chord-versions`)
        ).json()
        return data.versions.find((v: { id: number }) => v.id === own)
          .chordsBySlideId[slideId]
      })
      .toBeNull()
    const { data: after } = await (
      await request.get(`/api/songs/${songId}`)
    ).json()
    expect(after.slides[0].chords).toEqual(songChords)

    // With the default chords picked, the editor shows the song's own.
    await choose(request, null)
    await page.reload()
    await page.getByTestId('song-editor-mode-text').click()
    // The text editor keeps its chords view on from last time.
    await expect(page.getByTestId('song-chords-view')).toBeVisible()
    await expect(page.getByTestId('chord-version-editing-note')).toHaveCount(0)
    await expect(page.getByTestId('slide-chord')).toHaveText(
      songChords.map((c: { chord: string }) => c.chord),
    )
  })
})
