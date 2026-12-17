import { expect, type Frame, type Page } from '@playwright/test'

/**
 * The web app (`bun run build:public`) in specs: its API is the server it
 * reached (the church PC over WebRTC, or its own in the browser, T-175),
 * called from the page the way the app calls it.
 */

/** The address the web app calls its server at (config WEB_APP_API_ORIGIN). */
export const WEB_APP_API = 'http://church-pc.invalid'

/** A page running the web app, or a frame of one (the landing's demo). */
type AppPage = Page | Frame

export interface ApiAnswer {
  status: number
  json: { data?: unknown } | null
}

/** A call to the page's own server, as the app makes it (through its tunnel). */
export async function pageApi(
  page: AppPage,
  method: string,
  path: string,
  body?: unknown,
): Promise<ApiAnswer> {
  const answer = page.evaluate(
    async ({ api, method, path, body }) => {
      try {
        const response = await fetch(`${api}${path}`, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
        return { status: response.status, json: await response.json() }
      } catch {
        // Not started yet: the page can't reach its server.
        return { status: 0, json: null }
      }
    },
    { api: WEB_APP_API, method, path, body },
  )
  // A page that starts over (its server went away) is reached again later.
  return answer.catch(() => ({ status: 0, json: null }))
}

/** Only the PC serves music: the phone's own server answers 503. */
export async function onThePc(page: Page): Promise<boolean> {
  return (await pageApi(page, 'GET', '/api/music/folders')).status !== 503
}

/** A song's id on the page's own server (each database has its own ids). */
export async function findSong(
  page: Page,
  title: string,
): Promise<number | undefined> {
  const found = await pageApi(
    page,
    'GET',
    `/api/songs/search?q=${encodeURIComponent(title)}`,
  )
  expect(found.status, JSON.stringify(found.json)).toBe(200)
  return (found.json?.data as { id: number; title: string }[]).find(
    (song) => song.title === title,
  )?.id
}

export async function findSchedule(
  page: Page,
  title: string,
): Promise<number | undefined> {
  const schedules = await pageApi(page, 'GET', '/api/schedules')
  return (schedules.json?.data as { id: number; title: string }[]).find(
    (schedule) => schedule.title === title,
  )?.id
}

/** Nothing more of the library arrived for this long: its filling in is stuck. */
const LIBRARY_STALLED_MS = 180_000
const LIBRARY_POLL_MS = 2000

/** What of its library the page's server holds so far, and whether it is all in. */
async function libraryProgress(page: AppPage) {
  const loading = (await pageApi(page, 'GET', '/api/sync/library-loading')).json
    ?.data as { church: boolean; songs: boolean; bible: boolean } | null
  const songs = (await pageApi(page, 'GET', '/api/songs?limit=1')).json
    ?.data as { total?: number } | null
  const bibles = (await pageApi(page, 'GET', '/api/bible/translations')).json
    ?.data as { verseCount: number }[] | null
  return {
    done: !!loading && !loading.church && !loading.songs && !loading.bible,
    churchRead: !!loading && !loading.church,
    seen: JSON.stringify([
      loading,
      songs?.total,
      bibles?.map((bible) => bible.verseCount),
    ]),
  }
}

/**
 * Long enough for a test whose phone fills in the church's whole library
 * (waitForLibrary): minutes on a CI runner. One that stalls fails sooner.
 */
export const LIBRARY_TEST_TIMEOUT_MS = 900_000

/**
 * Waits until the page's own server holds its whole library: the church's
 * first sync (or a guest's song library) and the Bible fill in after the
 * app opens (the Bible only once it shows: nothing loads before). That goes
 * at the machine's pace (a church's 26,000 songs: under a minute on a fast
 * Mac, over three on a CI runner), so it waits as long as more keeps
 * arriving, and fails once nothing did for LIBRARY_STALLED_MS.
 */
export async function waitForLibrary(page: AppPage) {
  await whileLibraryFills(page, async (progress) => progress.done)
}

/**
 * Waits until the page's own server has read the church's library (its
 * first sync), at the machine's pace; the Bible may still be filling in.
 * Fails once nothing more arrived for LIBRARY_STALLED_MS.
 */
export async function waitForChurchRead(page: AppPage) {
  await whileLibraryFills(page, async (progress) => progress.churchRead)
}

/**
 * Waits until the page's own server finds the church's song `title` and
 * returns its id: it arrives with the church's first sync, at the
 * machine's pace (waitForLibrary). Fails once that sync ended without it,
 * or nothing more arrived for LIBRARY_STALLED_MS.
 */
export async function waitForSong(page: Page, title: string) {
  let id: number | undefined
  await whileLibraryFills(page, async (progress) => {
    id = await findSong(page, title)
    // The sync had ended before this search: the song never came.
    if (progress.churchRead) {
      expect(id, `${title} is not in the church's library`).toBeDefined()
    }
    return id !== undefined
  })
  return id as number
}

/** Polls `ready` while the page's library fills in; fails once it stalls. */
async function whileLibraryFills(
  page: AppPage,
  ready: (
    progress: Awaited<ReturnType<typeof libraryProgress>>,
  ) => Promise<boolean>,
) {
  await expect(page.locator('#loading-screen')).toBeHidden({
    timeout: LIBRARY_STALLED_MS,
  })
  let seen = ''
  let movedAt = Date.now()
  for (;;) {
    const progress = await libraryProgress(page)
    if (await ready(progress)) return
    if (progress.seen !== seen) {
      seen = progress.seen
      movedAt = Date.now()
    }
    expect(
      Date.now() - movedAt,
      `The library stopped filling in: ${seen}`,
    ).toBeLessThan(LIBRARY_STALLED_MS)
    await page.waitForTimeout(LIBRARY_POLL_MS)
  }
}

/** Waits for the web app to start its server and sign in. */
export async function waitForApp(page: AppPage) {
  await expect
    .poll(async () => (await pageApi(page, 'GET', '/api/auth/me')).status, {
      timeout: 150_000,
      intervals: [1000],
    })
    .toBe(200)
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 30_000 })
}
