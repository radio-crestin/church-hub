import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The song's title in a corner of the projector, so the room remembers it
 * (T-029). It is an element of a screen's song layout, off until a screen
 * turns it on, and it shows on every slide of the song — first (with the
 * gama) and last (with the Amin) too.
 */

const KEY = 'GAMA-Re'
const LYRICS = ['Title first verse', 'Title middle verse', 'Title last verse']

async function createScreen(request: APIRequestContext): Promise<number> {
  const response = await request.post('/api/screens', {
    data: { name: `E2E SongTitle ${Date.now()}`, type: 'primary' },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.id as number
}

async function songConfig(request: APIRequestContext, screenId: number) {
  const { data } = await (await request.get(`/api/screens/${screenId}`)).json()
  return data.contentConfigs
}

async function showTitle(
  request: APIRequestContext,
  screenId: number,
  extra: Record<string, unknown> = {},
) {
  const { song } = await songConfig(request, screenId)
  song.songTitle = { ...song.songTitle, hidden: false, ...extra }
  const put = await request.put(`/api/screens/${screenId}/config/song`, {
    data: { config: song },
  })
  expect(put.ok()).toBeTruthy()
}

async function createSong(
  request: APIRequestContext,
  title: string,
  extra: Record<string, unknown> = {},
) {
  const response = await request.post('/api/songs', {
    data: {
      ...extra,
      title,
      keyLine: KEY,
      slides: LYRICS.map((text, i) => ({
        content: `<p>${text}${i === LYRICS.length - 1 ? ' Amin' : ''}</p>`,
        sortOrder: i,
      })),
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function navigate(request: APIRequestContext, direction: string) {
  const response = await request.post('/api/presentation/navigate-temporary', {
    data: { direction, requestTimestamp: Date.now() },
  })
  expect(response.ok()).toBeTruthy()
}

/** The text as drawn: each text is preceded by a hidden copy used to measure it. */
function shown(page: Page, text: string) {
  return page.getByText(text, { exact: true }).last()
}

test('the song title is off on a new screen, and once on shows on every slide, with its number', async ({
  page,
  request,
}) => {
  const screenId = await createScreen(request)
  const title = `Cântarea de test ${Date.now()}`
  const songId = await createSong(request, title)
  const stamp = Date.now()
  // The songbook "Pe Drumul Credinței" (PDC), as the church's songs are
  // stored: the number leads the title, "019 - La masa Ta…".
  const name = 'Pe Drumul Credinței'
  const { data: categories } = await (
    await request.get('/api/categories')
  ).json()
  let category = categories.find((c: { name: string }) => c.name === name)
  const created = !category
  if (created) {
    category = (
      await (await request.post('/api/categories', { data: { name } })).json()
    ).data
  }
  const numbered = await createSong(request, `019 - La masa Ta ${stamp}`, {
    categoryId: category.id,
  })
  // A number kept only as the hymn number counts too.
  const hymn = await createSong(request, `Cântare cu număr ${stamp}`, {
    hymnNumber: '12',
  })
  const present = (id: number, slideIndex: number) =>
    request.post('/api/presentation/temporary-song', {
      data: { songId: id, slideIndex },
    })

  try {
    await test.step('off on a new screen, set on the song layout alone', async () => {
      const configs = await songConfig(request, screenId)
      expect(configs.song.songTitle).toMatchObject({
        hidden: true,
        showNumber: false,
      })
      expect(configs.song_first_slide.songTitle).toBeUndefined()
      expect(configs.song_last_slide.songTitle).toBeUndefined()
      await present(songId, 0)
      await page.goto(`/screen/${screenId}`)
      await expect(shown(page, LYRICS[0])).toBeVisible({ timeout: 15000 })
      await expect(page.getByText(title, { exact: true })).toHaveCount(0)
    })

    await test.step('once on, it shows on the first, middle and last slides', async () => {
      await showTitle(request, screenId)
      await page.reload()
      // First slide: its own layout (with the gama) still shows the title.
      await expect(shown(page, LYRICS[0])).toBeVisible({ timeout: 15000 })
      await expect(shown(page, KEY)).toBeVisible()
      await expect(shown(page, title)).toBeVisible()
      await navigate(request, 'next')
      await expect(shown(page, LYRICS[1])).toBeVisible()
      await expect(shown(page, title)).toBeVisible()
      // Last slide: its own layout (with the Amin) shows it too.
      await navigate(request, 'next')
      await expect(page.getByText(LYRICS[2]).last()).toBeVisible()
      await expect(shown(page, title)).toBeVisible()
    })

    await test.step('a numbered song: the title alone, or its songbook and number', async () => {
      await present(numbered, 1)
      await expect(shown(page, `La masa Ta ${stamp}`)).toBeVisible()
      await expect(page.getByText(/PDC 19|019 -/)).toHaveCount(0)

      await showTitle(request, screenId, { showNumber: true })
      await page.reload()
      await expect(shown(page, `PDC 19 · La masa Ta ${stamp}`)).toBeVisible({
        timeout: 15000,
      })
      await present(hymn, 1)
      await expect(shown(page, `12 · Cântare cu număr ${stamp}`)).toBeVisible()
    })
  } finally {
    await request.post('/api/presentation/stop')
    for (const id of [songId, numbered, hymn]) {
      await request.delete(`/api/songs/${id}`)
    }
    if (created) await request.delete(`/api/categories/${category.id}`)
    await request.delete(`/api/screens/${screenId}`)
  }
})
