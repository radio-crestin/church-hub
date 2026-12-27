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
    // Only where they aren't the projector's, the presenter's, it says so.
    await expect(musician.page.getByTestId('preview-notes')).toHaveText(
      'Your own chords, not the projector’s',
    )
    await expect(page.getByTestId('preview-notes')).toHaveCount(0)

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
    // Nothing may change here: longer than a pushed update takes.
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

/**
 * The chords' icon button beside the preview's screen button (T-360): who has
 * it, how it says a version is chosen, and that the row and the menu hold in a
 * narrow or a scrolled preview.
 */
test.describe("The chords' icon button", () => {
  let versionId = 0

  test.beforeAll(async ({ request }) => {
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Chords icon ${Date.now()}`,
        // Enough slides for a tablet's page to scroll.
        slides: Array.from({ length: 14 }, (_, sortOrder) => ({
          content: SLIDE,
          chords: chordsOf(DEFAULT_CHORD),
          sortOrder,
        })),
      },
    })
    expect(song.status()).toBe(201)
    const created = (await song.json()).data
    songId = created.id
    slideId = created.slides[0].id
    versionId = await createVersion(request, 'Capo 2', ADMIN_CHORD)
    const user = await request.post('/api/users', {
      data: {
        name: `E2E Chords icon viewer ${Date.now()}`,
        permissions: ['songs.view', 'control_room.view', 'displays.view'],
      },
    })
    expect(user.ok()).toBe(true)
    musicianId = (await user.json()).data.user.id
  })

  test.afterAll(async ({ request }) => {
    if (songId) await request.delete(`/api/songs/${songId}`)
    if (musicianId) await request.delete(`/api/users/${musicianId}`)
  })

  test('someone who may neither present nor edit screens has it, alone in the row', async ({
    browser,
    request,
  }) => {
    const { context, page } = await musicianPage(browser)
    await openSong(page, request)
    await expect(page.getByTestId('song-control-prev')).toHaveCount(0)
    await expect(page.getByTestId('preview-screen-picker')).toHaveCount(0)
    await page.getByTestId('chord-version-picker').click()
    await expect(
      page.getByTestId(`chord-version-option-${versionId}`),
    ).toBeVisible()
    // Another's version is theirs to choose, not to change.
    await page.getByTestId(`chord-version-option-${versionId}`).click()
    await expect(page.getByTestId('chord-version-picker')).toHaveAccessibleName(
      'Chords: Capo 2',
    )
    await page.getByTestId('chord-version-picker').click()
    await expect(page.getByTestId('chord-version-new')).toBeVisible()
    for (const action of ['edit', 'rename', 'make-default', 'delete'])
      await expect(page.getByTestId(`chord-version-${action}`)).toHaveCount(0)
    await context.close()
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`a chosen version stands out on the icon in the ${theme} theme`, async ({
      page,
      request,
    }) => {
      await page.route('**/api/settings/app_settings/theme', (route) =>
        route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
      )
      await choose(request, null)
      await openSong(page, request)
      const picker = page.getByTestId('chord-version-picker')
      const screen = page.getByTestId('preview-screen-picker')
      const background = () =>
        picker.evaluate((button) => getComputedStyle(button).backgroundColor)
      const token = (name: string) =>
        page.evaluate((variable) => {
          const probe = document.createElement('i')
          probe.style.color = `var(${variable})`
          document.body.append(probe)
          const { color } = getComputedStyle(probe)
          probe.remove()
          return color
        }, name)
      await expect(page.locator('html')).toHaveClass(new RegExp(theme))
      await expect(picker).toHaveAccessibleName('Chords: Default chords')
      await expect.poll(background).toBe(await token('--ch-field'))
      // The same size as the screen button it sits beside.
      const [chordsBox, screenBox] = [
        await picker.boundingBox(),
        await screen.boundingBox(),
      ]
      expect(chordsBox?.width).toBe(screenBox?.width)
      expect(chordsBox?.height).toBe(screenBox?.height)
      expect(chordsBox?.y).toBe(screenBox?.y)

      await picker.click()
      await page.getByTestId(`chord-version-option-${versionId}`).click()
      await expect(picker).toHaveAccessibleName('Chords: Capo 2')
      await page.mouse.move(0, 0)
      await expect.poll(background).toBe(await token('--ch-selected'))
      expect(await token('--ch-selected')).not.toBe(await token('--ch-field'))
    })
  }

  test('a phone has it in the slides toolbar, 44px, opening a sheet that fits', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await openSong(page, request)
    const picker = page.getByTestId('chord-version-picker')
    await expect(picker).toHaveCount(1)
    const box = await picker.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
    // Beside the slide text's size buttons, not on a row of its own.
    const size = await page
      .getByTestId(/^song-slides-font/)
      .first()
      .boundingBox()
    const middle = (size?.y ?? 0) + (size?.height ?? 0) / 2
    expect(middle).toBeGreaterThan(box?.y ?? 0)
    expect(middle).toBeLessThan((box?.y ?? 0) + (box?.height ?? 0))
    await picker.click()
    await expect(page.getByRole('menu')).toBeInViewport({ ratio: 1 })
  })

  test('Previous and Next stay centred and inside a preview dragged narrower', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1024, height: 800 })
    await openSong(page, request)
    const row = page.getByTestId('song-control-controls')
    for (const wanted of [230, 200, 150]) {
      const before = await row.boundingBox()
      const edges = await page.getByRole('separator').evaluateAll((all) =>
        all
          .map((one) => one.getBoundingClientRect())
          .filter(({ height, width }) => height > width)
          .map(({ left, width }) => left + width / 2),
      )
      const edge = Math.max(...edges.filter((x) => x < (before?.x ?? 0)))
      await page.mouse.move(edge, 200)
      await page.mouse.down()
      // The slides' column shares what the drag takes: past the target.
      await page.mouse.move(edge + (before?.width ?? 0) - wanted, 200, {
        steps: 5,
      })
      await page.mouse.up()
      await expect
        .poll(async () => (await row.boundingBox())?.width)
        .toBeLessThan((before?.width ?? 0) - 10)
      const { left, right, buttons } = await row.evaluate((element) => {
        const box = element.getBoundingClientRect()
        return {
          left: box.left,
          right: box.right,
          // Not those of the chords' dialogs, closed until asked for.
          buttons: [
            ...element.querySelectorAll<HTMLElement>('button:not(dialog *)'),
          ].map((button) => {
            const b = button.getBoundingClientRect()
            // Pressed near any corner, it is this button that is hit: no
            // panel cuts it off and no other one covers it.
            const isWhole = [b.left + 6, b.right - 6].every((x) =>
              [b.top + 6, b.bottom - 6].every((y) =>
                button.contains(document.elementFromPoint(x, y)),
              ),
            )
            return {
              id: button.dataset.testid ?? '',
              left: b.left,
              right: b.right,
              top: b.top,
              bottom: b.bottom,
              isWhole,
            }
          }),
        }
      })
      const width = `in a row of ${Math.round(right - left)}px`
      const at = (id: string) => {
        const found = buttons.find((button) => button.id === id)
        if (!found) throw new Error(`no ${id} ${width}`)
        return found
      }
      expect(buttons).toHaveLength(4)
      const centre =
        (at('song-control-prev').left + at('song-control-next').right) / 2
      expect
        .soft(Math.abs(centre - (left + right) / 2), `off centre ${width}`)
        .toBeLessThanOrEqual(1)
      const cutOff = buttons.filter(
        (button) =>
          !button.isWhole || button.left < left - 1 || button.right > right + 1,
      )
      expect.soft(cutOff, `cut off ${width}`).toEqual([])
      const overlaps = buttons.flatMap((one, index) =>
        buttons
          .slice(index + 1)
          .filter(
            (other) =>
              one.left < other.right &&
              other.left < one.right &&
              one.top < other.bottom &&
              other.top < one.bottom,
          )
          .map((other) => `${one.id} and ${other.id}`),
      )
      expect.soft(overlaps, `overlapping ${width}`).toEqual([])
    }
  })

  for (const button of ['chord-version-picker', 'preview-screen-picker']) {
    test(`on a tablet the menu of ${button} never leaves its button as the page scrolls`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize({ width: 900, height: 700 })
      await openSong(page, request)
      const opener = page.getByTestId(button)
      await opener.click()
      const menu = page.getByRole('menu')
      await expect(menu).toBeVisible()
      const pinned = page.getByTestId('workspace-pinned')
      // Every state the scroll goes through: pinned, the stage shrinks and
      // hides its buttons.
      await pinned.evaluate((element) => {
        new MutationObserver(() => {
          if (element.dataset.stuck === 'true')
            document.body.dataset.wasStuck = 'true'
        }).observe(element, { attributeFilter: ['data-stuck'] })
      })
      await page.mouse.move(400, 560)
      await page.mouse.wheel(0, 150)
      await expect(page.locator('body')).toHaveAttribute(
        'data-was-stuck',
        'true',
      )
      // Closed with its button, or still beside it.
      await expect
        .poll(() =>
          page.evaluate((testId) => {
            const open = document.querySelector('[role="menu"]')
            const from = document.querySelector(`[data-testid="${testId}"]`)
            if (!open) return 'closed'
            const m = open.getBoundingClientRect()
            const b = from?.getBoundingClientRect()
            const beside =
              !!b?.width &&
              m.left <= b.right &&
              m.right >= b.left &&
              Math.min(
                Math.abs(m.top - b.bottom),
                Math.abs(b.top - m.bottom),
              ) <= 16
            return beside
              ? 'beside it'
              : `away from it, at ${Math.round(m.left)},${Math.round(m.top)}`
          }, button),
        )
        .toMatch(/^(closed|beside it)$/)
    })
  }

  test('on a tablet the page stays where it was scrolled to as the preview shrinks', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 900, height: 700 })
    await openSong(page, request)
    const pinned = page.getByTestId('workspace-pinned')
    await expect(pinned).toHaveAttribute('data-stuck', 'false')
    await pinned.evaluate((element) => {
      element.dataset.changes = '0'
      new MutationObserver(() => {
        element.dataset.changes = `${Number(element.dataset.changes) + 1}`
      }).observe(element, { attributeFilter: ['data-stuck'] })
    })
    await page.mouse.move(400, 560)
    // A short way: once the preview is small, little is left to scroll.
    await page.mouse.wheel(0, 150)
    const shareOfStage = async () => {
      const stage = await page.getByTestId('song-phone-stage').boundingBox()
      const preview = await page.getByTestId('live-preview').boundingBox()
      return (preview?.width ?? 0) / (stage?.width ?? 1)
    }
    await expect.poll(shareOfStage).toBeLessThan(0.41)
    await expect(pinned).toHaveAttribute('data-stuck', 'true')
    // Not back and forth between large and small.
    await expect(pinned).toHaveAttribute('data-changes', '1')
  })
})
