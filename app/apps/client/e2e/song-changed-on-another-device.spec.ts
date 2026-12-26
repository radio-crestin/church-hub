import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { shownSlide } from './helpers/presented-song'

/**
 * A song kept in memory (on the screens, on a page that shows it, in the
 * editor) takes what another device changes in it, however the change comes:
 * saved there, or by an import. The sync's and a song source's ways are in
 * cloud-sync.api.spec.ts and song-updates.api.spec.ts.
 */

const slidesOf = (words: string[]) =>
  words.map((word, sortOrder) => ({
    content: `<p>${word}</p>`,
    label: `V${sortOrder + 1}`,
    sortOrder,
  }))

/** Saves the song as another device would: the page hears nothing of it here. */
async function saveElsewhere(
  request: APIRequestContext,
  song: { id?: number; title: string },
  words: string[],
): Promise<number> {
  const response = await request.post('/api/songs', {
    data: { ...song, slides: slidesOf(words) },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data.id
}

/** Imports the song over the one the library has. */
async function importElsewhere(
  request: APIRequestContext,
  title: string,
  words: string[],
) {
  const response = await request.post('/api/songs/batch', {
    data: {
      songs: [{ title, slides: slidesOf(words) }],
      overwriteDuplicates: true,
    },
  })
  expect(response.ok()).toBe(true)
}

/** What a page would lose if it was loaded again. */
const mark = (page: Page) =>
  page.evaluate(() => {
    ;(window as { sameLoad?: boolean }).sameLoad = true
  })
const isSameLoad = (page: Page) =>
  page.evaluate(() => (window as { sameLoad?: boolean }).sameLoad === true)

test.use({ viewport: { width: 1440, height: 900 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('sidebar-collapsed', 'true')
  })
})

test('a song imported again elsewhere changes on the screens and on the page that shows it', async ({
  page,
  request,
}) => {
  const title = `E2E Imported Again ${Date.now()}`
  const id = await saveElsewhere(request, { title }, ['Unu', 'Doi'])
  try {
    await page.addInitScript(() => {
      window.localStorage.setItem('song-editor-layout', 'powerpoint')
    })
    await page.goto(`/songs/${id}`)
    const thumbs = page.getByTestId('stage-thumbnail')
    await expect(thumbs).toHaveCount(2)
    await mark(page)
    await request.post('/api/presentation/temporary-song', {
      data: { songId: id, slideIndex: 1 },
    })

    await importElsewhere(request, title, ['Unu', 'Doi, corectat'])
    await expect.poll(() => shownSlide(request)).toBe('<p>Doi, corectat</p>')
    await expect(thumbs.nth(1)).toContainText('Doi, corectat')

    // A verse more before the one on the screens.
    await importElsewhere(request, title, ['Nou', 'Unu', 'Doi, corectat'])
    await expect(thumbs).toHaveCount(3)
    expect(await shownSlide(request)).toBe('<p>Doi, corectat</p>')
    expect(await isSameLoad(page)).toBe(true)
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${id}`)
  }
})

test('who may add songs but not edit them never changes one, on the screens or in the library', async ({
  request,
  playwright,
  baseURL,
}) => {
  const title = `E2E Not Theirs ${Date.now()}`
  const id = await saveElsewhere(request, { title }, ['Unu', 'Doi'])
  const created = await request.post('/api/users', {
    data: {
      name: `E2E Adds Songs ${Date.now()}`,
      permissions: ['songs.view', 'songs.create'],
      password: 'adds-songs',
    },
  })
  const userId = (await created.json()).data.user.id as number
  const adder = await playwright.request.newContext({ baseURL })
  const imports = async (name: string, overwriteDuplicates: boolean) => {
    const songs = [{ title: name, slides: slidesOf(['Altele']) }]
    const response = await adder.post('/api/songs/batch', {
      data: { songs, overwriteDuplicates },
    })
    return response.status()
  }
  try {
    const login = await adder.post('/api/auth/login', {
      data: { userId, password: 'adds-songs' },
    })
    expect(login.ok()).toBe(true)
    await request.post('/api/presentation/temporary-song', {
      data: { songId: id, slideIndex: 1 },
    })

    expect(await imports(title, true)).toBe(403)
    // A song it adds never takes the place of one there.
    expect(await imports(title, false)).toBe(201)
    const chosen = await adder.post('/api/song-sources/any/changed', {
      data: { songIds: [id], action: 'update' },
    })
    expect(chosen.status()).toBe(403)

    expect(await shownSlide(request)).toBe('<p>Doi</p>')
    const saved = (await (await request.get(`/api/songs/${id}`)).json()).data
    expect(
      saved.slides.map(({ content }: { content: string }) => content),
    ).toEqual(['<p>Unu</p>', '<p>Doi</p>'])
  } finally {
    await adder.dispose()
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/users/${userId}`)
    await request.delete(`/api/songs/${id}`)
  }
})

test('a verse added elsewhere never moves the screens to other words', async ({
  request,
}) => {
  const title = `E2E Verse Added ${Date.now()}`
  // The chorus comes back after each verse: V1 C1 V2 C1.
  const withChorus = (verses: string[]) =>
    [verses[0], 'Refren', ...verses.slice(1)].map((word, sortOrder) => ({
      content: `<p>${word}</p>`,
      label: word === 'Refren' ? 'C1' : `V${sortOrder + 1}`,
      sortOrder,
    }))
  const created = await request.post('/api/songs', {
    data: { title, slides: withChorus(['Unu', 'Doi']) },
  })
  const song = (await created.json()).data as {
    id: number
    slides: { id: number; content: string }[]
  }
  const shownAt = async () => {
    const { data } = await (await request.get('/api/presentation/state')).json()
    return data.temporaryContent.data.currentSlideIndex as number
  }
  try {
    await request.post('/api/presentation/temporary-song', {
      data: { songId: song.id, slideIndex: 3 },
    })
    expect(await shownSlide(request)).toBe('<p>Refren</p>')
    await request.post('/api/songs', {
      data: {
        id: song.id,
        title,
        slides: [
          { content: '<p>Zero</p>', label: 'V0', sortOrder: 0 },
          ...song.slides.map((slide, at) => ({
            ...slide,
            sortOrder: at + 1,
          })),
        ],
      },
    })
    // Its second time, not the first: what comes next is what came next.
    expect(await shownSlide(request)).toBe('<p>Refren</p>')
    expect(await shownAt()).toBe(4)
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${song.id}`)
  }
})

test('the editor takes a save made elsewhere, unless something was typed in it', async ({
  page,
  request,
}) => {
  const title = `E2E Editor Elsewhere ${Date.now()}`
  const id = await saveElsewhere(request, { title }, ['Unu', 'Doi'])
  try {
    await page.goto(`/songs/${id}?edit=text`)
    const input = page.getByTestId('song-text-input')
    await expect(input).toHaveValue(/Unu/)

    await saveElsewhere(request, { id, title }, ['Unu de acolo', 'Doi'])
    await expect(input).toHaveValue(/Unu de acolo/)

    await input.fill((await input.inputValue()).replace('Doi', 'Doi de aici'))
    const read = page.waitForResponse((response) =>
      response.url().endsWith(`/api/songs/${id}`),
    )
    await saveElsewhere(request, { id, title }, ['Trei de acolo', 'Doi'])
    await read
    await expect(input).toHaveValue(/Doi de aici/)
    await expect(input).not.toHaveValue(/Trei de acolo/)
  } finally {
    await request.delete(`/api/songs/${id}`)
  }
})
