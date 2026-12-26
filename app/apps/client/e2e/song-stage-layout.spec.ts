import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { pressNavigationShortcut } from './helpers/navigation-shortcut'

/**
 * The PowerPoint layout ('song-editor-layout' in localStorage): the song page
 * is the stage editor. Editing is implicit (click the stage, change slide to
 * stop) and autosaves, speaker notes too; Next/Prev, the keys and a
 * presenter remote move the live slide and the stage with it, also mid-edit.
 */

/** The slide the server is projecting for the live song, or null. */
async function liveSlideIndex(
  request: APIRequestContext,
): Promise<number | null> {
  const response = await request.get('/api/presentation/state')
  const { data } = await response.json()
  return data.temporaryContent?.type === 'song'
    ? (data.temporaryContent.data.currentSlideIndex as number)
    : null
}

async function createSong(
  request: APIRequestContext,
  slides: string[],
  keyLine?: string,
) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Stage ${Date.now()}`,
      keyLine,
      slides: slides.map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function slideContent(
  request: APIRequestContext,
  songId: number,
  index: number,
) {
  const { data } = await (await request.get(`/api/songs/${songId}`)).json()
  return data.slides[index].content as string
}

async function openStage(page: Page, songId: number, slideCount: number) {
  await page.addInitScript(() => {
    window.localStorage.setItem('song-editor-layout', 'powerpoint')
    window.localStorage.setItem('song-stage:notes-collapsed', 'false')
  })
  await page.goto(`/songs/${songId}`)
  const thumbs = page.getByTestId('stage-thumbnail')
  await expect(thumbs).toHaveCount(slideCount, { timeout: 10000 })
  return thumbs
}

test('the stage edits a slide in place and saves every word typed', async ({
  page,
  request,
}) => {
  const songId = await createSong(
    request,
    ['Verse one', 'Verse two'],
    'Do Major',
  )
  try {
    await openStage(page, songId, 2)
    const stage = page.locator('[data-editing]')
    await expect(stage).toContainText('Verse one')
    await expect(page.getByTestId('slide-canvas-editable')).toHaveCount(0)

    // Click the stage to start editing; typing steadily spans several
    // autosaves, so most of the text arrives while one is on its way.
    await stage.click()
    const editable = page.getByTestId('slide-canvas-editable')
    await editable.click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('Verse one EDITED')
    await page.keyboard.type(' and every word typed after it, one at a time', {
      delay: 60,
    })
    await expect
      .poll(() => slideContent(request, songId, 0), { timeout: 10000 })
      .toContain(
        'Verse one EDITED and every word typed after it, one at a time',
      )
    // A slides-only save keeps the key.
    const { data } = await (await request.get(`/api/songs/${songId}`)).json()
    expect(data.keyLine).toBe('Do Major')

    await test.step('a paste keeps the copied form without extra whitespace', async () => {
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.press('Delete')
      await editable.evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        range.collapse(false)
        window.getSelection()?.removeAllRanges()
        window.getSelection()?.addRange(range)
        const dt = new DataTransfer()
        dt.setData('text/plain', 'Verse one   \n\n\n\nVerse two\t')
        el.dispatchEvent(
          new ClipboardEvent('paste', {
            clipboardData: dt,
            bubbles: true,
            cancelable: true,
          }),
        )
      })
      await expect
        .poll(() => slideContent(request, songId, 0), { timeout: 10000 })
        .toContain('<p>Verse one</p><p></p><p>Verse two</p>')
      const content = await slideContent(request, songId, 0)
      expect(content).not.toContain('\t')
      expect(content).not.toMatch(/ <\/p>/)
      expect(content).not.toContain('<p></p><p></p>')
    })

    await test.step('a speaker note typed below the canvas is kept per slide', async () => {
      const notes = page.getByTestId('slide-notes-textarea')
      await notes.fill('Dim the lights here')
      await expect
        .poll(async () => {
          const { data } = await (
            await request.get(`/api/songs/${songId}`)
          ).json()
          return data.slides[0].notes
        })
        .toBe('Dim the lights here')
      await page.getByTestId('stage-thumbnail').nth(1).click()
      await expect(notes).toHaveValue('')
      await page.getByTestId('stage-thumbnail').nth(0).click()
      await expect(notes).toHaveValue('Dim the lights here')
    })
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})

test('Next/Prev, the arrow keys, a remote and the shortcuts move the live slide and the stage', async ({
  page,
  request,
}) => {
  const songId = await createSong(request, [
    'Slide one',
    'Slide two',
    'Slide three',
    'Slide four',
    'Slide five',
  ])
  try {
    const thumbs = await openStage(page, songId, 5)
    const next = page.getByTestId('stage-next')
    const prev = page.getByTestId('stage-prev')
    const stage = page.locator('[data-editing]')
    const isLive = async (index: number) => {
      await expect.poll(() => liveSlideIndex(request)).toBe(index)
      await expect(thumbs.nth(index)).toHaveAttribute('aria-current', 'true')
    }

    await test.step('with nothing projected, Next/Prev only browse the canvas', async () => {
      await expect(prev).toBeDisabled()
      await next.click()
      await expect(thumbs.nth(1)).toHaveAttribute('aria-current', 'true')
      await prev.click()
      await expect(thumbs.nth(0)).toHaveAttribute('aria-current', 'true')
      await expect(page.getByTestId('stage-hide')).toHaveCount(0)
    })

    await page.getByTestId('stage-present').click()
    await expect(page.getByTestId('stage-hide')).toBeVisible({
      timeout: 10000,
    })
    await isLive(0)

    await test.step('arrow keys and a presenter remote (PageDown, Space, PageUp)', async () => {
      await page.keyboard.press('ArrowRight')
      await isLive(1)
      await page.keyboard.press('PageDown')
      await isLive(2)
      await page.keyboard.press('Space')
      await isLive(3)
      await page.keyboard.press('PageUp')
      await isLive(2)
      await page.keyboard.press('ArrowLeft')
      await isLive(1)
    })

    await test.step('Next mid-edit saves the edit and moves on in one click', async () => {
      await stage.click()
      await expect(stage).toHaveAttribute('data-editing', 'true')
      await page.keyboard.type(' edited')
      await next.click()
      await isLive(2)
      await expect(stage).toHaveAttribute('data-editing', 'false')
      await expect
        .poll(() => slideContent(request, songId, 1), { timeout: 10000 })
        .toContain('edited')
    })

    await test.step('PageDown inside the slide editor moves the live slide on', async () => {
      await stage.click()
      await expect(page.getByTestId('slide-canvas-editable')).toBeVisible()
      // Arrow keys still move the caret in the text.
      await page.keyboard.press('ArrowLeft')
      expect(await liveSlideIndex(request)).toBe(2)
      await page.keyboard.press('PageDown')
      await isLive(3)
      await expect(stage).toHaveAttribute('data-editing', 'false')
    })

    await test.step('a configured shortcut moves one slide, even on a key the page binds', async () => {
      await pressNavigationShortcut(page, 'prev', 'F1')
      await isLive(2)
      // One press that reaches the page as a key AND as the shortcut.
      await page.keyboard.press('PageDown')
      await pressNavigationShortcut(page, 'next', 'PageDown')
      await isLive(3)
      await pressNavigationShortcut(page, 'next', 'F2')
      await isLive(4)
    })

    await page.getByTestId('stage-hide').click()
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${songId}`)
  }
})

test('the stage follows the live slide moved from anywhere, but not while a slide is edited', async ({
  page,
  request,
}) => {
  const screens = await (await request.get('/api/screens')).json()
  const screenId = (screens.data as Array<{ id: number }>)[0]?.id
  expect(screenId, 'the seeded screen').toBeTruthy()
  const songId = await createSong(request, [
    'Slide one',
    'Slide two',
    'Slide three',
    'Slide four',
    'Slide five',
  ])
  /** Moves the projector the way another device or MIDI does. */
  const moveProjector = (direction: 'next' | 'prev') =>
    request.post('/api/presentation/navigate-temporary', {
      data: { direction, requestTimestamp: Date.now() },
    })

  try {
    const thumbs = await openStage(page, songId, 5)

    // Put up and moved on from somewhere else: the stage keeps up.
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await expect(page.getByTestId('stage-hide')).toBeVisible({
      timeout: 10000,
    })
    await moveProjector('next')
    await expect(thumbs.nth(1)).toHaveAttribute('aria-current', 'true')

    // The projection window's own arrows.
    const projection = await page.context().newPage()
    await projection.goto(`/screen/${screenId}`)
    await projection.waitForLoadState('networkidle')
    await projection.keyboard.press('ArrowRight')
    await expect.poll(() => liveSlideIndex(request)).toBe(2)
    await expect(thumbs.nth(2)).toHaveAttribute('aria-current', 'true')
    await projection.close()

    // A slide being edited stays put: only the live marker moves on.
    const stage = page.locator('[data-editing]')
    await stage.click()
    await expect(stage).toHaveAttribute('data-editing', 'true')
    await moveProjector('next')
    await expect(
      thumbs.nth(3).getByTestId('stage-thumbnail-live'),
    ).toBeVisible()
    await expect(thumbs.nth(2)).toHaveAttribute('aria-current', 'true')
    await expect(stage).toHaveAttribute('data-editing', 'true')

    // Once editing is over, the next move is followed again.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await expect(stage).toHaveAttribute('data-editing', 'false')
    await moveProjector('next')
    await expect.poll(() => liveSlideIndex(request)).toBe(4)
    await expect(thumbs.nth(4)).toHaveAttribute('aria-current', 'true')
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${songId}`)
  }
})
