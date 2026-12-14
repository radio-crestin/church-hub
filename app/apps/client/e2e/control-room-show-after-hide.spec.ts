import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Show undoes Hide. Whatever Escape or the Hide button takes off the
 * projection (a song, a verse), Show puts back: in the control room's header,
 * its phone bar, and the Bible page's panel. With nothing on the projection
 * the header has nothing to hide: it offers a Show that is off, and Escape
 * leaves it so. Escape in an open sidebar menu or popover closes it and
 * leaves the projection alone.
 */

const HIDE = /^(hide|ascunde)/i
const SHOW = /^(show|afișează)/i
const VERSE = 'Fiindcă atât de mult a iubit Dumnezeu lumea'

async function presentation(request: APIRequestContext) {
  return (await (await request.get('/api/presentation/state')).json()).data
}

function presentSong(request: APIRequestContext, songId: number) {
  return request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
}

function presentVerse(request: APIRequestContext) {
  return request.post('/api/presentation/temporary-bible', {
    data: {
      verseId: 9138,
      reference: 'Ioan 3:16',
      text: VERSE,
      translationAbbreviation: 'VDC',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      bookCode: 'JHN',
      chapter: 3,
      currentVerseIndex: 15,
    },
  })
}

const lamp = (page: Page) => page.getByTestId('control-room-live')
const header = (page: Page) => page.getByTestId('control-room-panel')

async function expectLive(page: Page, live: boolean) {
  await expect(lamp(page)).toHaveAttribute('data-live', String(live))
}

test.describe('Show after Hide', () => {
  let songId: number

  test.beforeAll(async ({ request }) => {
    const created = await request.post('/api/songs', {
      data: {
        title: `E2E Show After Hide ${Date.now()}`,
        slides: [
          { content: 'First slide', sortOrder: 0 },
          { content: 'Second slide', sortOrder: 1 },
        ],
      },
    })
    expect(created.status()).toBe(201)
    songId = (await created.json()).data.id
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/stop')
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
  })

  test('Show brings back the song Escape hid', async ({ page, request }) => {
    await presentSong(request, songId)
    await page.goto('/present')
    await expectLive(page, true)

    await page.keyboard.press('Escape')
    await expectLive(page, false)

    await header(page).getByRole('button', { name: SHOW }).click()
    await expectLive(page, true)
    await expect(header(page).getByRole('button', { name: HIDE })).toBeVisible()
  })

  test('the arrows leave a hidden song where it was hidden, so Show brings back that slide', async ({
    page,
    request,
  }) => {
    await presentSong(request, songId)
    await page.goto('/present')
    await expectLive(page, true)

    await page.keyboard.press('Escape')
    await expectLive(page, false)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    // Both presses have reached the page (and would have reached the
    // server) by the time Enter shows the song again.
    await page.keyboard.press('Enter')
    await expectLive(page, true)
    expect(
      (await presentation(request)).temporaryContent.data.currentSlideIndex,
    ).toBe(0)
  })

  test('Show brings back the song Hide hid', async ({ page, request }) => {
    await presentSong(request, songId)
    await page.goto('/present')
    await expectLive(page, true)

    await header(page).getByRole('button', { name: HIDE }).click()
    await expectLive(page, false)

    await header(page).getByRole('button', { name: SHOW }).click()
    await expectLive(page, true)
    expect((await presentation(request)).temporaryContent?.data?.songId).toBe(
      songId,
    )
  })

  test('with nothing on the projection, Show is off and Escape keeps it so', async ({
    page,
    request,
  }) => {
    // Stopping leaves the projection unhidden, with only the clock on it.
    await presentSong(request, songId)
    await request.post('/api/presentation/stop')
    expect((await presentation(request)).isHidden).toBe(false)

    await page.goto('/present')
    await expectLive(page, false)
    const show = header(page).getByRole('button', { name: SHOW })
    await expect(show).toBeDisabled()
    await expect(header(page).getByRole('button', { name: HIDE })).toHaveCount(
      0,
    )

    await page.keyboard.press('Escape')
    await expect
      .poll(async () => (await presentation(request)).isHidden)
      .toBe(true)
    await expect(show).toBeDisabled()
    await expectLive(page, false)
  })

  test('Escape in the account menu closes the menu and keeps the song on', async ({
    page,
    request,
  }) => {
    await presentSong(request, songId)
    await page.goto('/present')
    await expectLive(page, true)

    await page.getByRole('button', { name: /^(account|cont)$/i }).click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    // The press was the menu's: the projection never blinked.
    await page.waitForTimeout(500)
    expect((await presentation(request)).isHidden).toBe(false)
    await expectLive(page, true)
  })

  test('Escape in the preview’s screen picker closes it and keeps the song on', async ({
    page,
    request,
  }) => {
    await presentSong(request, songId)
    await page.goto('/present')
    await expectLive(page, true)

    await page.getByTestId('preview-screen-picker').click()
    const picker = page.getByRole('menu')
    await expect(picker).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()
    await page.waitForTimeout(500)
    expect((await presentation(request)).isHidden).toBe(false)
    await expectLive(page, true)
  })

  test('on a phone, Project brings back the song Hide hid', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await presentSong(request, songId)
    await page.goto('/present')
    await expectLive(page, true)

    await page.getByTestId('control-room-phone-hide').click()
    await expectLive(page, false)

    await page.getByTestId('control-room-phone-project').click()
    await expectLive(page, true)
  })

  test('on the Bible page, Show brings back the verse Hide hid', async ({
    page,
    request,
  }) => {
    await presentVerse(request)
    await page.goto('/bible')
    const panel = page.getByRole('button', { name: HIDE }).first()
    await expect(panel).toBeVisible()

    await panel.click()
    const show = page.getByRole('button', { name: SHOW })
    await expect(show).toBeEnabled()

    await show.click()
    await expect
      .poll(async () => {
        const state = await presentation(request)
        return !state.isHidden && state.temporaryContent?.type
      })
      .toBe('bible')
  })
})
