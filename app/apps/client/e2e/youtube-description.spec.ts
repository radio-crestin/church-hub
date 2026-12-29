import {
  type APIRequestContext,
  type Browser,
  expect,
  test,
} from '@playwright/test'

import { readAutomation, switchAutomation } from './helpers/automations'
import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import {
  type MockYouTubeApi,
  startMockYouTubeApi,
} from './helpers/mock-youtube-api'

/**
 * T-420: of what is shown during a livestream, the YouTube description and
 * its timeline list the Bible verses, each once where it was first shown,
 * unless the YouTube settings say otherwise (songs, both, none). The YouTube
 * API and OBS are local stand-ins; nothing reaches a real channel.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

/** YouTube's shortest chapter: what is shown for less is passed over. */
const CHAPTER_MS = 10_200
const DESCRIPTION = 'Biserica Exemplu: serviciul de duminică.'
/** With a divider of the operator's own, which is no list of Church Hub's. */
const DIVIDED = `${DESCRIPTION}\n\n———\n\nVă așteptăm!`
const SEPARATOR = '─── • ───'

interface Verse {
  id: number
  verse: number
  text: string
}
interface Bible {
  id: number
  abbreviation: string
  books: { id: number; bookCode: string; bookName: string }[]
}

let youtube: MockYouTubeApi
let obs: MockObs
let server: ExtraServer
let api: APIRequestContext
let bible: Bible
let songs: { id: number; title: string }[]

async function get<T>(path: string): Promise<T> {
  const response = await api.get(path)
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data
}

async function post(path: string, data?: object) {
  const response = await api.post(path, { data })
  expect(response.ok(), await response.text()).toBe(true)
}

test.beforeAll(async () => {
  youtube = await startMockYouTubeApi()
  obs = await startMockObs()
  server = new ExtraServer()
  await server.start({ YOUTUBE_API_ORIGIN: youtube.origin })
  api = await server.adminRequest()
  await server.skipOnboarding(api)
  const tokens = await connectYouTube(api, {
    accessToken: 'e2e-access',
    refreshToken: 'e2e-refresh',
    expiresAt: Date.now() + 24 * 3600 * 1000,
    channelName: 'Biserica Exemplu',
  })
  expect(tokens.ok()).toBe(true)
  await configure({ titleTemplate: 'Serviciu divin', description: DESCRIPTION })
  await api.put('/api/livestream/obs/config', {
    data: { host: '127.0.0.1', port: obs.port, password: '' },
  })
  await post('/api/livestream/obs/connect')

  const [translation] = await get<Omit<Bible, 'books'>[]>(
    '/api/bible/translations',
  )
  bible = {
    ...translation,
    books: await get(`/api/bible/books/${translation.id}`),
  }
  songs = (await get<{ songs: typeof songs }>('/api/songs?limit=2')).songs
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await obs?.close()
  await youtube?.close()
})

async function configure(settings: Record<string, unknown>) {
  const response = await api.put('/api/livestream/youtube/config', {
    data: settings,
  })
  expect(response.ok(), await response.text()).toBe(true)
}

async function versesOf(
  bookCode: string,
  chapter: number,
  from: number,
  to = from,
) {
  const book = bible.books.find((b) => b.bookCode === bookCode)
  if (!book) throw new Error(`No ${bookCode}`)
  const verses = await get<Verse[]>(`/api/bible/verses/${book.id}/${chapter}`)
  return {
    book,
    verses: verses.filter((v) => v.verse >= from && v.verse <= to),
  }
}

/** `translationId`: shows it as another translation's. */
async function showVerse(
  bookCode: string,
  chapter: number,
  verse: number,
  translationId = bible.id,
) {
  const { book, verses } = await versesOf(bookCode, chapter, verse)
  await post('/api/presentation/temporary-bible', {
    verseId: verses[0].id,
    reference: `${book.bookName} ${chapter}:${verse}`,
    text: verses[0].text,
    translationAbbreviation: bible.abbreviation,
    bookName: book.bookName,
    translationId,
    bookId: book.id,
    bookCode,
    chapter,
    currentVerseIndex: verse - 1,
  })
}

async function showPassage(
  bookCode: string,
  chapter: number,
  from: number,
  to: number,
) {
  const { book, verses } = await versesOf(bookCode, chapter, from, to)
  await post('/api/presentation/temporary-bible-passage', {
    translationId: bible.id,
    translationAbbreviation: bible.abbreviation,
    bookCode,
    bookName: book.bookName,
    startChapter: chapter,
    startVerse: from,
    endChapter: chapter,
    endVerse: to,
    verses: verses.map((v) => ({
      verseId: v.id,
      verse: v.verse,
      text: v.text,
    })),
  })
}

/** A schedule slide's verses: one text, joined from the passage's. */
async function showSlideVerses(
  bookCode: string,
  chapter: number,
  from: number,
  to: number,
) {
  const { book, verses } = await versesOf(bookCode, chapter, from, to)
  await post('/api/presentation/temporary-versete-tineri', {
    entries: [
      {
        id: 1,
        personName: 'Ana',
        reference: `${book.bookName} ${chapter}:${from}-${to}`,
        bookCode,
        bookName: book.bookName,
        startChapter: chapter,
        startVerse: from,
        endChapter: chapter,
        endVerse: to,
        text: verses.map((v) => v.text).join(' '),
        sortOrder: 0,
      },
    ],
  })
}

const showSong = (index: number) =>
  post('/api/presentation/temporary-song', { songId: songs[index].id })

/**
 * A livestream showing each step for a chapter's length (the first as it
 * starts): the descriptions it wrote to the video, in order.
 */
async function stream(steps: (() => Promise<void>)[]): Promise<string[]> {
  const before = youtube.requests.length
  await post('/api/presentation/clear-temporary')
  await steps[0]()
  await post('/api/livestream/obs/stream/start')
  for (const step of steps.slice(1)) {
    await new Promise((resolve) => setTimeout(resolve, CHAPTER_MS))
    await step()
  }
  await new Promise((resolve) => setTimeout(resolve, CHAPTER_MS))
  await post('/api/livestream/obs/stream/stop')
  return youtube.requests
    .slice(before)
    .filter((r) => r.method === 'PUT' && r.path === '/youtube/v3/videos')
    .map((r) => JSON.parse(r.body).snippet.description as string)
}

const TIMESTAMP = /^(\d+):(\d\d) (.+)$/
/** The timeline's titles, once its times are checked: from 0:00, 10 s apart. */
function chaptersOf(description: string): string[] {
  const chapters = description.split('\n').flatMap((line) => {
    const match = line.match(TIMESTAMP)
    return match
      ? [{ at: Number(match[1]) * 60 + Number(match[2]), title: match[3] }]
      : []
  })
  if (chapters.length > 0) {
    expect(chapters.length).toBeGreaterThanOrEqual(3)
    expect(chapters[0].at).toBe(0)
  }
  chapters.slice(1).forEach((chapter, i) => {
    expect(chapter.at - chapters[i].at).toBeGreaterThanOrEqual(10)
  })
  return chapters.map(({ title }) => title)
}

async function lines(
  bookCode: string,
  chapter: number,
  from: number,
  to = from,
) {
  const { verses } = await versesOf(bookCode, chapter, from, to)
  return verses.map((v) => `${v.verse} ${v.text}`).join('\n')
}

test('by default the description and the timeline list only the Bible verses, each once where it was first shown', async () => {
  const written = await stream([
    () => showSong(0),
    () => showVerse('JHN', 3, 16),
    () => showSong(1),
    // The first of them again: only the two new ones are listed.
    () => showPassage('JHN', 3, 16, 18),
    () => showSlideVerses('ROM', 8, 28, 29),
    // Again, in another translation and from another place.
    () => showVerse('JHN', 3, 16, bible.id + 1000),
    () => showSlideVerses('JHN', 3, 17, 18),
    () => showVerse('ROM', 8, 29),
  ])
  const description = written.at(-1) ?? ''
  test.info().attach('description.txt', { body: description })

  const john = (await versesOf('JHN', 3, 16)).book.bookName
  const romans = (await versesOf('ROM', 8, 28)).book.bookName
  expect(chaptersOf(description)).toEqual([
    'Serviciu divin',
    `${john} 3:16`,
    `${john} 3:17-18`,
    `${romans} 8:28-29`,
  ])
  const [base, separator, , ...texts] = description.split('\n\n')
  expect([base, separator]).toEqual([DESCRIPTION, SEPARATOR])
  expect(texts).toEqual([
    `${john} 3:16\n${await lines('JHN', 3, 16)}`,
    `${john} 3:17-18\n${await lines('JHN', 3, 17, 18)}`,
    `${romans} 8:28-29\n${await lines('ROM', 8, 28, 29)}`,
  ])
})

async function openYouTubeSettings(browser: Browser) {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
    locale: 'en-US',
  })
  const page = await context.newPage()
  await page.goto('/settings/livestream/youtube')
  return page
}

test('the YouTube settings choose songs and verses separately for the description and the timeline', async ({
  browser,
}) => {
  const page = await openYouTubeSettings(browser)
  const section = page.getByTestId('youtube-settings-details')
  const box = (group: RegExp, name: RegExp) =>
    section.getByRole('group', { name: group }).getByRole('checkbox', { name })
  const inDescription = /descriere|description/i
  const inTimeline = /cronologia|timeline/i
  const verses = /verse/i
  const songsBox = /cântări|songs/i
  await expect(box(inDescription, verses)).toBeChecked()
  await expect(box(inDescription, songsBox)).not.toBeChecked()
  await expect(box(inTimeline, verses)).toBeChecked()
  await expect(box(inTimeline, songsBox)).not.toBeChecked()

  await box(inDescription, verses).uncheck()
  await box(inDescription, songsBox).check()
  await box(inTimeline, songsBox).check()
  const save = page.getByTestId('youtube-settings-save')
  await save.click()
  await expect(save).toBeDisabled()
  await page.reload()
  await expect(box(inDescription, verses)).not.toBeChecked()
  await expect(box(inDescription, songsBox)).toBeChecked()
  await expect(box(inTimeline, verses)).toBeChecked()
  await expect(box(inTimeline, songsBox)).toBeChecked()
  await page.context().close()

  await configure({ titleTemplate: 'Serviciu divin', description: DESCRIPTION })
  const description =
    (
      await stream([
        () => showSong(0),
        () => showVerse('JHN', 3, 16),
        () => showSong(1),
        () => showSong(0),
      ])
    ).at(-1) ?? ''
  const john = (await versesOf('JHN', 3, 16)).book.bookName
  expect(chaptersOf(description)).toEqual([
    songs[0].title,
    `${john} 3:16`,
    songs[1].title,
  ])
  // The texts: the songs only, each once.
  const texts = description.split('\n\n').slice(3).join('\n\n')
  const titles = texts
    .split('\n')
    .filter((line) => songs.some((song) => song.title === line))
  expect(titles).toEqual([songs[0].title, songs[1].title])
  expect(texts).not.toContain(`${john} 3:16`)
})

test('under three chapters there is no timeline, and what an earlier stream listed is not carried on', async () => {
  const past = await get<{ description: string }>(
    '/api/livestream/youtube/broadcasts/past-wednesday/template',
  )
  expect(past.description).toBe('Seara de rugăciune.')

  await configure({
    description: `${DIVIDED}\n\n${SEPARATOR}\n\nCe mare ești\nO, Doamne mare`,
    descriptionVerses: true,
    descriptionSongs: false,
    timelineVerses: true,
    timelineSongs: false,
  })
  const written = await stream([() => showVerse('PSA', 23, 1)])
  const psalms = (await versesOf('PSA', 23, 1)).book.bookName
  expect(written.at(-1)).toBe(
    `${DIVIDED}\n\n${SEPARATOR}\n\n${psalms} 23:1\n${await lines('PSA', 23, 1)}`,
  )
})

test('with nothing chosen the description stays as it was written', async () => {
  await configure({
    description: DIVIDED,
    descriptionVerses: false,
    timelineVerses: false,
  })
  const written = await stream([() => showVerse('PSA', 23, 1)])
  for (const description of written) expect(description).toBe(DIVIDED)
})

test('the Automations page holds the description back without losing what is chosen', async ({
  browser,
}) => {
  const written = () => readAutomation(api, 'youtube:chapters')
  await configure({
    description: DIVIDED,
    descriptionVerses: false,
    descriptionSongs: true,
    timelineVerses: false,
    timelineSongs: false,
  })
  expect(await written()).toMatchObject({
    enabled: true,
    what: { songs: true, verses: false },
  })

  await switchAutomation(api, 'youtube:chapters', false)
  expect(await written()).toMatchObject({
    enabled: false,
    what: { songs: true, verses: false },
  })
  for (const description of await stream([() => showSong(0)])) {
    expect(description).toBe(DIVIDED)
  }

  const page = await openYouTubeSettings(browser)
  const hint = page
    .getByTestId('youtube-settings-details')
    .getByTestId('automation-held-back')
  await expect(hint).toContainText(/Off in Automations|Oprit în Automatizări/)
  await switchAutomation(api, 'youtube:chapters', true)
  await expect(hint).toHaveCount(0)
  await page.context().close()
  expect((await stream([() => showSong(0)])).at(-1)).toContain(songs[0].title)

  // With nothing chosen it is off, and turning it on chooses the verses.
  await configure({ descriptionSongs: false })
  expect(await written()).toMatchObject({ enabled: false })
  await switchAutomation(api, 'youtube:chapters', true)
  expect(await written()).toMatchObject({
    enabled: true,
    what: { songs: false, verses: true },
  })
})
