import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectOption } from './helpers/select-option'

/**
 * The one song editor (T-201). Edit, the last button of the song page's top
 * bar, opens the PowerPoint-style slide editor right there (on a computer;
 * a phone opens the text); "Text" turns the whole song into one text (#labels,
 * a blank line between slides, the chords kept on their words) and back; the song's details sit beside it; Save stores it all, and
 * never the fields it was not given (the key once went missing on a verses
 * edit); Cancel asks before throwing changes away.
 */

interface StoredSong {
  title: string
  keyLine: string | null
  author: string | null
  slides: Array<{
    content: string
    label: string | null
    notes: string | null
    chords: Array<{ wordIndex: number; chord: string }> | null
  }>
}

async function storedSong(request: APIRequestContext, songId: number) {
  const { data } = await (await request.get(`/api/songs/${songId}`)).json()
  return data as StoredSong
}

/** Save stores the song and closes the editor. */
async function save(page: Page) {
  await page.getByTestId('song-editor-save').click()
  await expect(page.getByTestId('song-editor')).toHaveCount(0, {
    timeout: 10000,
  })
}

const titleInput = (page: Page) =>
  page.getByTestId('song-editor-details').locator('input').first()

test.use({ viewport: { width: 1600, height: 900 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('sidebar-collapsed', 'true')
  })
})

test('a song edited as slides and as text keeps its chords, labels, notes and key', async ({
  page,
  request,
}) => {
  const title = `E2E Song editor ${Date.now()}`
  const response = await request.post('/api/songs', {
    data: {
      title,
      keyLine: 'Sol Major',
      author: 'E2E Author',
      slides: [
        {
          content: '<p>Har minunat ce m-a salvat</p>',
          sortOrder: 0,
          label: 'V1',
          notes: 'Încet',
          chords: [
            { wordIndex: 0, chord: 'G' },
            { wordIndex: 2, chord: 'D' },
          ],
        },
        { content: '<p>Refrenul cântării</p>', sortOrder: 1, label: 'C1' },
      ],
    },
  })
  expect(response.status()).toBe(201)
  const songId = (await response.json()).data.id as number

  try {
    await test.step('Edit, the last button of the bar, opens the slide editor', async () => {
      await page.goto(`/songs/${songId}`)
      const edit = page.getByTestId('song-edit')
      await expect(edit).toBeVisible()
      expect(
        await edit.evaluate(
          (button) => button.parentElement?.lastElementChild === button,
        ),
      ).toBe(true)
      await edit.click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}\\?edit=slides`))
      await expect(page.getByTestId('stage-thumbnail')).toHaveCount(2)
      await expect(page.getByTestId('slide-canvas-box')).toContainText(
        'Har minunat',
      )
    })

    await test.step('Cancel asks before discarding a change', async () => {
      await titleInput(page).fill(`${title} (renunț)`)
      await page.getByTestId('song-editor-cancel').click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: /renunță|discard/i }).click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}$`))
      expect((await storedSong(request, songId)).title).toBe(title)
    })

    await test.step('a chord and a label are put on a slide in the slide editor', async () => {
      await page.goto(`/songs/${songId}?edit=slides`)
      await page.getByTestId('stage-thumbnail').nth(1).click()
      const toggle = page.getByTestId('slide-chords-toggle')
      if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
        await toggle.click()
      }
      await page.getByTestId('slide-chord-word').nth(1).click()
      await page.getByTestId('slide-chord-filter').fill('Am')
      await page.keyboard.press('Enter')
      // Shown in the app's language (La minor is "Lam" in Romanian).
      await expect(page.getByTestId('slide-chord')).toHaveText([/^(Am|Lam)$/])
      await selectOption(page.getByTestId('slide-label-select'), 'C2')
    })

    await test.step('Text shows the song as text; its edits come back as slides', async () => {
      await page.getByTestId('song-editor-mode-text').click()
      const textarea = page.getByTestId('song-text-input')
      await expect(textarea).toHaveValue(
        'Har minunat ce m-a salvat\n\nRefrenul cântării',
      )
      await expect(page.getByTestId('song-text-slide-label')).toHaveText([
        'V1',
        'C2',
      ])
      // Chords and labels stay off the text and on their slides; a chord typed
      // in brackets still lands on its word, and a label typed as `#V2` is
      // the slide's.
      await textarea.fill(
        '#V1\nHar minunat ce [Em]m-a salvat\n\n#C2\nRefrenul cântării nou\n\n#V2\n[C]A doua strofă',
      )
      await expect(page.getByTestId('song-text-slide-label')).toHaveText([
        'V1',
        'C2',
        'V2',
      ])
      await page.getByTestId('song-editor-mode-slides').click()
      await expect(page.getByTestId('stage-thumbnail')).toHaveCount(3)
      await expect(page.getByTestId('stage-thumbnail').nth(1)).toContainText(
        'Refrenul cântării nou',
      )
    })

    await test.step('the details are edited beside the slides and saved with them', async () => {
      await titleInput(page).fill(`${title} (nou)`)
      await expect(page.getByTestId('song-editor-title')).toHaveText(
        `${title} (nou)`,
      )
      await save(page)
      const song = await storedSong(request, songId)
      expect(song.title).toBe(`${title} (nou)`)
      expect(song.keyLine).toBe('Sol Major')
      expect(song.author).toBe('E2E Author')
      expect(song.slides).toHaveLength(3)
      expect(song.slides[0]).toMatchObject({
        label: 'V1',
        // The note was not in the text and stays with its slide.
        notes: 'Încet',
        chords: [
          { wordIndex: 0, chord: 'G' },
          { wordIndex: 2, chord: 'D' },
          { wordIndex: 3, chord: 'Em' },
        ],
      })
      expect(song.slides[1].label).toBe('C2')
      expect(song.slides[1].chords).toEqual([{ wordIndex: 1, chord: 'Am' }])
      expect(song.slides[2]).toMatchObject({
        label: 'V2',
        chords: [{ wordIndex: 0, chord: 'C' }],
      })
    })

    await test.step('a save updates only the fields it sends; null clears one', async () => {
      const update = async (data: Record<string, unknown>) => {
        const res = await request.post('/api/songs', {
          data: { id: songId, title: `${title} (nou)`, ...data },
        })
        expect(res.status()).toBe(200)
        return (await res.json()).data as StoredSong
      }
      const versesOnly = await update({
        slides: [{ content: 'Verse one edited', sortOrder: 0 }],
      })
      expect(versesOnly).toMatchObject({
        keyLine: 'Sol Major',
        author: 'E2E Author',
      })
      const keyOnly = await update({ keyLine: 'Do' })
      expect(keyOnly.author).toBe('E2E Author')
      expect(keyOnly.slides).toHaveLength(1)
      expect((await update({ keyLine: null })).keyLine).toBeNull()
    })

    await test.step('slides are reordered', async () => {
      const saved = await request.post('/api/songs', {
        data: {
          id: songId,
          title: `${title} (nou)`,
          slides: ['A', 'B', 'C'].map((content, sortOrder) => ({
            content,
            sortOrder,
          })),
        },
      })
      const { slides } = (await saved.json()).data as {
        slides: { id: number }[]
      }
      const reordered = await request.put(
        `/api/songs/${songId}/slides/reorder`,
        {
          data: { slideIds: slides.map((slide) => slide.id).reverse() },
        },
      )
      expect(reordered.status()).toBe(200)
      expect(
        (await storedSong(request, songId)).slides.map((s) => s.content),
      ).toEqual(['C', 'B', 'A'])
    })
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})

test('a new song is typed slide by slide, and opens once saved', async ({
  page,
  request,
}) => {
  await test.step('an untouched new song closes without a prompt', async () => {
    await page.goto('/songs/new')
    await page.getByTestId('song-editor-cancel').click()
    await expect(page).toHaveURL(/\/songs\/?(\?|$)/)
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  const title = `E2E Typed song ${Date.now()}`
  await page.goto('/songs/new')
  await page.getByTestId('song-editor-mode-slides').click()
  await titleInput(page).fill(title)

  await test.step('a typed title asks before it is thrown away', async () => {
    await page.getByTestId('song-editor-cancel').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/songs\/new/)
  })

  // A click on the empty stage makes the first slide with the caret in it;
  // "Add slide" opens the next one ready to type.
  await page.getByTestId('slide-canvas-box').click()
  await expect(page.getByTestId('slide-canvas-editable')).toBeFocused()
  await page.keyboard.type('First verse')
  await page.getByTestId('stage-add-slide').click()
  await expect(page.getByTestId('slide-canvas-editable')).toBeFocused()
  await page.keyboard.type('Second verse')

  await page.getByTestId('song-editor-save').click()
  await expect(page).toHaveURL(/\/songs\/\d+(\?|$)/, { timeout: 10000 })
  const songId = Number(page.url().match(/\/songs\/(\d+)/)?.[1])
  try {
    expect(page.url()).not.toContain('edit=')
    await expect(page.getByTestId('song-edit')).toBeVisible()
    const { slides } = await storedSong(request, songId)
    expect(slides.map((slide) => slide.content)).toEqual([
      expect.stringContaining('First verse'),
      expect.stringContaining('Second verse'),
    ])
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})
