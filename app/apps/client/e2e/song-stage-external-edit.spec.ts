import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

/**
 * The PowerPoint stage holds its own copy of the song's slides so it can
 * autosave while the operator types. A save of the same song made elsewhere —
 * the song editor modal behind the Marcaje/Programe pencil, or the Edit page —
 * has to reach that copy: otherwise the stage keeps showing the old lyrics
 * until the song is reopened, and its next autosave writes them back over the
 * edit.
 */

interface SlideInput {
  content: string
  notes?: string
  styleOverrides?: { fontScale: number }
}

interface SavedSlide {
  id: number
  content: string
  notes: string | null
  styleOverrides: { fontScale?: number } | null
}

async function createSong(
  request: APIRequestContext,
  title: string,
  slides: SlideInput[],
): Promise<{ id: number }> {
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: slides.map((slide, index) => ({ ...slide, sortOrder: index })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data
}

async function readSlides(
  request: APIRequestContext,
  songId: number,
): Promise<SavedSlide[]> {
  const response = await request.get(`/api/songs/${songId}`)
  return (await response.json()).data.slides
}

async function removeSong(request: APIRequestContext, songId: number) {
  const response = await request.get('/api/song-bookmarks')
  const bookmarks = (await response.json()).data as Array<{
    id: number
    songId: number
  }>
  for (const bookmark of bookmarks) {
    if (bookmark.songId === songId) {
      await request.delete(`/api/song-bookmarks/${bookmark.id}`)
    }
  }
  await request.delete(`/api/songs/${songId}`)
}

async function openStage(page: Page, songId: number, slideCount: number) {
  await page.addInitScript(() => {
    window.localStorage.setItem('song-editor-layout', 'powerpoint')
    window.localStorage.setItem('song-detail:bookmarks-open', 'true')
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/songs/${songId}`)
  await page.waitForLoadState('networkidle')
  await expect(page.getByTestId('stage-thumbnail')).toHaveCount(slideCount, {
    timeout: 10000,
  })
}

/**
 * Rewrites the first slide in the editor modal opened from Marcaje and saves.
 * Resolves once the song page has fetched the song again, which is the moment
 * the stage gets to see the save.
 */
async function saveFirstSlideFromModal(
  page: Page,
  title: string,
  songId: number,
  text: string,
) {
  const row = page.getByTestId('bookmark-item').filter({ hasText: title })
  await expect(row).toBeVisible({ timeout: 10000 })
  await row.getByTestId('bookmark-song-edit').click()

  const modal = page.getByTestId('song-editor-modal')
  await expect(modal).toBeVisible({ timeout: 10000 })
  await replaceFirstSlideText(modal, text)

  const refetched = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith(`/api/songs/${songId}`),
  )
  await modal.getByTestId('song-editor-modal-save').click()
  await expect(modal).toBeHidden({ timeout: 10000 })
  await refetched
}

/** Rewrites the first slide's lyrics in the song editor's text mode. */
async function replaceFirstSlideText(editor: Locator, text: string) {
  await editor.getByTestId('song-editor-mode-text').click()
  const input = editor.getByTestId('song-text-input')
  await expect(input).toBeVisible({ timeout: 10000 })
  const [, ...rest] = (await input.inputValue()).split('\n\n')
  await input.fill([text, ...rest].join('\n\n'))
}

test('saves made elsewhere reach the PowerPoint stage, and its autosave never undoes them', async ({
  page,
  request,
}) => {
  const title = `E2E Stage Elsewhere ${Date.now()}`
  const song = await createSong(request, title, [
    {
      content: 'Alpha original',
      notes: 'Alpha speaker note',
      styleOverrides: { fontScale: 1.5 },
    },
    {
      content: 'Beta original',
      notes: 'Beta speaker note',
      styleOverrides: { fontScale: 0.8 },
    },
    { content: 'Gamma original' },
  ])
  const notesAndStyles = async () =>
    (await readSlides(request, song.id))
      .slice(0, 2)
      .map(({ notes, styleOverrides }) => ({ notes, styleOverrides }))
  const keptNotesAndStyles = [
    { notes: 'Alpha speaker note', styleOverrides: { fontScale: 1.5 } },
    { notes: 'Beta speaker note', styleOverrides: { fontScale: 0.8 } },
  ]

  try {
    await request.post('/api/song-bookmarks', { data: { songId: song.id } })
    await openStage(page, song.id, 3)
    const stage = page.locator('[data-editing]')
    const thumbs = page.getByTestId('stage-thumbnail')
    const editable = page.getByTestId('slide-canvas-editable')

    await test.step('a save from the editor modal shows on the stage without a reload', async () => {
      await expect(stage).toContainText('Alpha original')
      await saveFirstSlideFromModal(page, title, song.id, 'Alpha from modal')
      await expect(thumbs.nth(0)).toContainText('Alpha from modal')
      await expect(stage).toContainText('Alpha from modal')
      await expect(thumbs.nth(0)).toHaveAttribute('aria-current', 'true')
      // Notes and styling are not in the text: the save leaves them be.
      expect(await notesAndStyles()).toEqual(keptNotesAndStyles)
    })

    await test.step('editing the stage after it keeps the modal edit', async () => {
      await thumbs.nth(1).click()
      await stage.click()
      await expect(editable).toBeVisible()
      await page.keyboard.type(' plus stage')
      await expect
        .poll(async () => (await readSlides(request, song.id))[1].content)
        .toContain('plus stage')
      expect((await readSlides(request, song.id))[0].content).toContain(
        'Alpha from modal',
      )
    })

    await test.step('a save made elsewhere replaces the text of a slide open for editing', async () => {
      await thumbs.nth(2).click()
      await stage.click()
      await expect(editable).toContainText('Gamma original')
      const slides = await readSlides(request, song.id)
      const response = await request.post('/api/songs', {
        data: {
          id: song.id,
          title,
          slides: slides.map((slide, sortOrder) => ({
            id: slide.id,
            content: sortOrder === 2 ? 'Gamma from elsewhere' : slide.content,
            notes: slide.notes,
            styleOverrides: slide.styleOverrides,
            sortOrder,
          })),
        },
      })
      expect(response.ok()).toBeTruthy()
      await expect(editable).toContainText('Gamma from elsewhere')
      await expect(stage).toHaveAttribute('data-editing', 'true')
    })

    await test.step('a save from the song editor shows on the stage when it returns', async () => {
      await page.getByTestId('song-edit').click()
      // In the mode last chosen on this device: the text, since the modal.
      await page.waitForURL(/edit=(slides|text)/)
      await replaceFirstSlideText(
        page.getByTestId('song-editor'),
        'Alpha from edit page',
      )
      await page.getByTestId('song-editor-save').click()
      await page.waitForURL((url) => !url.search.includes('edit='))
      await expect(thumbs).toHaveCount(3)
      await expect(thumbs.nth(0)).toContainText('Alpha from edit page')
      expect(await notesAndStyles()).toEqual(keptNotesAndStyles)
    })
  } finally {
    await removeSong(request, song.id)
  }
})
