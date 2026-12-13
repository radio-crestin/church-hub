/**
 * The demo the app's screenshots show (the README's, the landing page's and
 * the store listings'): a signed-in page on a fresh database, with the
 * bundled song library and Bibles, a small program, Marcaje and a presented
 * song seeded here. No church data.
 */
import type {
  APIRequestContext,
  Browser,
  BrowserContextOptions,
  Page,
} from '@playwright/test'

export interface Demo {
  songIds: number[]
  scheduleId: number
}

export interface PageLook {
  theme: 'light' | 'dark'
  language: string
}

const DEMO_SONGS = [
  'Cât de mare eşti Isus',
  'Lauda pe Domnul o suflete',
  'Doamne sfinte Te marim',
  'Mare e Domnul',
  'Isus e Domnul',
]

const DEMO_KEYS = ['Do major', 'Sol major', 'Re major', 'La minor', 'Fa major']

async function json<T>(res: Awaited<ReturnType<APIRequestContext['get']>>) {
  if (!res.ok()) throw new Error(`${res.url()} → ${res.status()}`)
  return ((await res.json()) as { data: T }).data
}

async function signIn(request: APIRequestContext) {
  const users = await json<{ id: number; isSuperAdmin: boolean }[]>(
    await request.get('/api/auth/local-users'),
  )
  const admin = users.find((u) => u.isSuperAdmin)
  if (!admin) throw new Error('no super admin: use a fresh database')
  await json(
    await request.post('/api/auth/login', { data: { userId: admin.id } }),
  )
  // A fresh database opens on its first-run onboarding, in front of every page.
  await json(
    await request.post('/api/settings/app_settings', {
      data: { key: 'onboarding_pending', value: 'false' },
    }),
  )
}

/** A signed-in page in a theme and language, on the given device. */
export async function newSignedInPage(
  browser: Browser,
  look: PageLook,
  options: BrowserContextOptions,
): Promise<Page> {
  const context = await browser.newContext({
    ...options,
    colorScheme: look.theme,
  })
  await signIn(context.request)
  // The saved language would win over localStorage.
  await context.route('**/api/settings/app_settings/language', (route) =>
    route.fulfill({
      json: { data: { key: 'language', value: look.language } },
    }),
  )
  // A fresh database saves the dark theme, which would win over colorScheme.
  await context.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: look.theme } } }),
  )
  return context.newPage()
}

async function findSong(request: APIRequestContext, title: string) {
  const hits = await json<{ id: number; title: string }[]>(
    await request.get(`/api/songs/search?q=${encodeURIComponent(title)}`),
  )
  if (!hits[0]) throw new Error(`demo song not found: ${title}`)
  return hits[0].id
}

export async function present(
  request: APIRequestContext,
  songId: number,
  slideIndex = 1,
) {
  await json(
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex },
    }),
  )
}

export async function stopPresenting(request: APIRequestContext) {
  await json(await request.post('/api/presentation/stop'))
}

/** A real edit for Song history: the comma-below letters Romanian uses. */
async function fixCedillas(request: APIRequestContext, songId: number) {
  const song = await json<{
    title: string
    slides: { content: string; sortOrder: number; label: string | null }[]
  }>(await request.get(`/api/songs/${songId}`))
  const fix = (text: string) =>
    text.replaceAll('ş', 'ș').replaceAll('ţ', 'ț').replaceAll('Ţ', 'Ț')
  await json(
    await request.post('/api/songs', {
      data: {
        id: songId,
        title: fix(song.title),
        slides: song.slides.map(({ content, sortOrder, label }) => ({
          content: fix(content),
          sortOrder,
          label,
        })),
      },
    }),
  )
}

export async function seedDemo(request: APIRequestContext): Promise<Demo> {
  const songIds: number[] = []
  for (const title of DEMO_SONGS) songIds.push(await findSong(request, title))
  // A key on each song (Song Keys, program rows); the edit also starts each
  // song's history.
  for (const [i, id] of songIds.entries()) {
    const song = await json<{ title: string }>(
      await request.get(`/api/songs/${id}`),
    )
    await json(
      await request.post('/api/songs', {
        data: { id, title: song.title, keyLine: DEMO_KEYS[i] },
      }),
    )
  }

  await fixCedillas(request, songIds[0])

  const schedule = await json<{ id: number }>(
    await request.post('/api/schedules', {
      data: { title: 'Duminică dimineața' },
    }),
  )
  const translations = await json<{ id: number }[]>(
    await request.get('/api/bible/translations'),
  )
  const passage = {
    translationId: translations[0].id,
    bookCode: 'JHN',
    bookName: 'Ioan',
    startChapter: 3,
    startVerse: 16,
    endChapter: 3,
    endVerse: 18,
  }
  const items = [
    { songId: songIds[0] },
    { songId: songIds[1] },
    { biblePassage: passage },
    { songId: songIds[2] },
    { songId: songIds[3] },
  ]
  for (const data of items)
    await json(
      await request.post(`/api/schedules/${schedule.id}/items`, { data }),
    )
  for (const songId of songIds.slice(0, 4))
    await json(await request.post('/api/song-bookmarks', { data: { songId } }))

  // Song Keys lists what was presented.
  for (const songId of songIds.slice(1)) await present(request, songId)
  await stopPresenting(request)
  return { songIds, scheduleId: schedule.id }
}

export async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
}

/** Ioan 3:16 on the screens: a reference opens its chapter, Enter presents. */
export async function showJohn316(page: Page) {
  await open(page, '/bible')
  // The visible one: a layout can keep another, hidden, search box first.
  const search = page
    .getByPlaceholder(/search|caută/i)
    .filter({ visible: true })
    .first()
  await search.fill('Ioan 3:16')
  await page.waitForTimeout(2000)
  await search.press('Enter')
  await page.waitForTimeout(2000)
}
