import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { HubTap } from './helpers/hub-tap'
import { withDatabase } from './helpers/plain-secrets'
import { checkSource, setAutoUpdate } from './helpers/song-folder-source'
import { SyncService } from './helpers/sync-service'

/**
 * Cântări Creștine: every song on cantaricrestine.ro as one source, by book
 * and theme. The hub, here a real backend over a stand-in bucket, reads the
 * whole site into small files and an index of them, or leaves what is there.
 * The app syncs the source from the hub by default, in the
 * background: it downloads only the files that changed, waits while
 * something is projected, never doubles a song the church has and never
 * brings back one it deleted. The songs imported from the two books it
 * replaced stay linked to it.
 */

const SOURCE = 'cantari-crestine'
const INDEX = `${SOURCE}.json`
const SETTINGS = '/settings/songs/get-songs'
const tag = String(Date.now()).replace(/\d/g, (d) => 'abcdefghij'[Number(d)])

const siteSong = (
  id: string,
  [categoria_simbol, categoria]: [string, string],
  numar: string | null,
  denumire: string,
  descriere: string,
) => ({
  id,
  denumire,
  numar,
  descriere,
  url_fisier: `https://www.cantaricrestine.ro/cantari/${categoria_simbol}/${tag}-${id}.ppt`,
  categoria_simbol,
  categoria,
})

const LAUDELE: [string, string] = ['ld', 'Laudele Domnului']
const known = siteSong(
  '11',
  LAUDELE,
  '13',
  `Marire Tie ${tag}`,
  `${tag} mărire Ție în veci\n\n${tag} pe tronul Tău de har`,
)
const otherBook = siteSong(
  '12',
  ['cr', 'Carte Rosie'],
  '207',
  `Marire Tie ${tag}`,
  `${tag} stele și ape Îl cântă\n\n${tag} munții se pleacă în zori`,
)
const carol = siteSong(
  '13',
  ['co', 'Colinde'],
  null,
  `O noapte lina ${tag}`,
  `${tag} o noapte lină peste sat`,
)
const version = siteSong(
  '14',
  ['d', 'Diverse'],
  null,
  `Pe cale ${tag}_v2`,
  `${tag} pe cale merg cu bucurie`,
)
const versionTitle = `Pe cale ${tag} (v2)`
const silent = siteSong('15', LAUDELE, '14', `Fara versuri ${tag}`, '')
/** The site's songs now; a test changes them, and the hub reads them again. */
let onSite = [known, otherBook, carol, version, silent]

let site: Server
/** Songs the site says it has beyond those it gives: its answer is not whole. */
let missingFromAnswer = 1
const s3 = new FakeS3()
const hub = new SyncService()
/** What the app asks the hub. */
const tap = new HubTap(hub.url)
let server: ExtraServer
let api: APIRequestContext
/** The library's song from the replaced book. */
let linkedId: number

interface SongIndex {
  checksum: string
  shards: { name: string; hash: string }[]
}

/** The index the hub gives now, or null. */
async function readIndex(): Promise<SongIndex | null> {
  const res = await fetch(`${hub.url}/cdn/releases/song-sources/${INDEX}`)
  return res.ok ? res.json() : null
}

/** Changes the site's songs and waits for the hub's index of them; the song files that changed. */
async function publishSite(songs: typeof onSite): Promise<string[]> {
  const before = await readIndex()
  onSite = songs
  await expect
    .poll(async () => (await readIndex())?.checksum, { timeout: 60_000 })
    .not.toBe(before?.checksum)
  const hashes = new Set(before?.shards.map((shard) => shard.hash))
  const after = (await readIndex()) as SongIndex
  return after.shards
    .filter((shard) => !hashes.has(shard.hash))
    .map((shard) => shard.name)
}

/** What the app downloads of the source while `act` runs. */
async function downloadsOf(act: () => Promise<unknown>): Promise<string[]> {
  const from = tap.asked.length
  await act()
  return tap.asked.slice(from).filter((name) => name.startsWith(SOURCE))
}

async function songsTitled(title: string) {
  const res = await api.get(`/api/songs/search?q=${encodeURIComponent(title)}`)
  return ((await res.json()).data as { id: number; title: string }[]).filter(
    (hit) => hit.title === title,
  )
}

async function lackingSongs() {
  const res = await api.get(`/api/song-sources/${SOURCE}/lacking`)
  return (await res.json()).data as {
    title: string
    book: string | null
    theme: string | null
    hymnNumber: string | null
  }[]
}

async function updatesState() {
  const res = await api.get('/api/song-sources/updates')
  return (await res.json()).data as { offSourceIds: string[] }
}

/** The source's songs in a server's library, with their sync ids. */
const sourceSongs = async (of: ExtraServer) =>
  withDatabase(
    of.databasePath,
    (db) =>
      db
        .prepare('SELECT source_song_id, uuid FROM songs WHERE source_id = ?')
        .all(SOURCE) as { source_song_id: string; uuid: string }[],
  )

const listed = [
  {
    title: otherBook.denumire,
    book: 'Cântările Evangheliei (Cartea roșie)',
    theme: null,
    hymnNumber: '207',
  },
  { title: carol.denumire, book: null, theme: 'Colinde', hymnNumber: null },
  { title: versionTitle, book: null, theme: null, hymnNumber: null },
]

/** `updates`: 'false' for no check of its own, or how soon it starts and goes on. */
const serverEnv = (updates: string) => ({
  CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${tap.url}/cdn/releases/song-sources`,
  CHURCH_HUB_ONLINE_PROBE_URL: tap.url,
  CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
  CHURCH_HUB_SONG_UPDATES_AT_START: updates,
})

test.describe.configure({ mode: 'serial', timeout: 150_000 })
test.use({ actionTimeout: 30_000 })

test.beforeAll(async () => {
  test.setTimeout(300_000)
  // Two songs a page, like the site's own pages of 5,000.
  site = createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url ?? '', 'http://site')
    // It stands in for GitHub too, which has nothing for this spec.
    if (pathname !== '/api.php') {
      res.writeHead(404).end()
      return
    }
    const page = Number(searchParams.get('pagina'))
    const songs = onSite.slice((page - 1) * 2, page * 2)
    res.setHeader('content-type', 'application/json')
    res.end(
      JSON.stringify({
        paginatie: {
          total_rezultate: String(onSite.length + missingFromAnswer),
          total_pagini: Math.ceil(onSite.length / 2),
        },
        rezultate: Object.fromEntries(songs.map((song) => [song.id, song])),
      }),
    )
  })
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve))
  await s3.start()
  const { port } = site.address() as AddressInfo
  await hub.start(s3.endpoint, {
    RELEASES_SOURCE_URL: `http://127.0.0.1:${port}`,
    RELEASES_CHECK_SECONDS: '1',
    CANTARI_CRESTINE_API_URL: `http://127.0.0.1:${port}/api.php`,
    CANTARI_CRESTINE_CHECK_SECONDS: '1',
    CANTARI_CRESTINE_MIN_SONGS: '5',
  })
  await tap.start()
  server = new ExtraServer()
  await server.start(serverEnv('false'))
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await tap.stop()
  await hub.dispose()
  await s3.stop()
  site?.close()
})

test('the hub gives the whole site, and an answer that is not whole changes nothing', async () => {
  const logged = (line: string | RegExp) =>
    expect.poll(() => hub.log, { timeout: 60_000 }).toMatch(line)
  await logged(/but the site has 6/)
  expect(await readIndex()).toBeNull()

  // Far fewer songs than the site has.
  const whole = onSite
  onSite = onSite.slice(0, 2)
  missingFromAnswer = 0
  await logged(/the site gave 2 songs, fewer than 5/)
  expect(await readIndex()).toBeNull()

  const files = await publishSite(whole)
  await logged(/4 songs of the site's 5, (\d+) of \1 files changed/)
  // The same songs again: nothing to upload.
  await logged(new RegExp(`site's 5, 0 of ${files.length + 1} files changed`))
  // Nothing of it is anywhere but with the releases.
  expect(
    [...s3.objects.keys()].filter((key) => key.includes(SOURCE)),
  ).toHaveLength(files.length + 1)
  for (const key of s3.objects.keys()) {
    if (key.includes(SOURCE)) expect(key).toContain('/releases/files/')
  }
})

test('waiting for approval, its songs are offered by book, and known ones stay linked', async () => {
  // Imported from Laudele Domnului before, by the site's own song id, with
  // words the site has corrected since: only the id tells it is this song.
  const before = await api.post('/api/songs/batch', {
    data: {
      songs: [
        {
          title: `013 - ${known.denumire}`,
          sourceId: 'laudele-domnului',
          sourceSongId: known.id,
          slides: known.descriere.split('\n\n').map((line, sortOrder) => ({
            content: `<p>${line.replace('în veci', 'mereu')}</p>`,
            sortOrder,
          })),
        },
      ],
    },
  })
  expect(before.ok()).toBeTruthy()
  linkedId = (await before.json()).data.songIds[0]

  const { data: sources } = await (await api.get('/api/song-sources')).json()
  const ids = sources.map((source: { id: string }) => source.id)
  expect(ids).toContain(SOURCE)
  expect(ids).not.toContain('laudele-domnului')
  expect(ids).not.toContain('pe-drumul-credintei')

  await setAutoUpdate(api, false)
  const check = await checkSource(api, SOURCE)
  expect(check).toMatchObject({ imported: 0, updated: 0, changedCount: 1 })
  expect(await songsTitled(carol.denumire)).toHaveLength(0)

  // The linked song is not offered; another book's song of the same title is.
  const offered = await lackingSongs()
  expect(offered).toHaveLength(listed.length)
  expect(offered).toEqual(
    expect.arrayContaining(listed.map((song) => expect.objectContaining(song))),
  )
})

test('Song discovery filters them by book and theme, and imports the picked ones', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page: Page = await context.newPage()
  await setAppLanguage(page, 'en')
  await page.goto('/songs/discover')

  const row = (title: string) =>
    page.locator('[data-index]').filter({ hasText: title })
  await expect(row(carol.denumire)).toBeVisible()
  // A whole site's songs wait to be picked.
  await expect(row(carol.denumire).getByRole('checkbox')).not.toBeChecked()
  await expect(row(otherBook.denumire)).toContainText(
    'No. 207 · Cântările Evangheliei (Cartea roșie)',
  )
  await expect(page.getByText('Free to use and share')).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'cantaricrestine.ro' }),
  ).toHaveAttribute('href', 'https://www.cantaricrestine.ro')

  await test.step('a hymn number finds its song', async () => {
    const search = page.getByRole('searchbox', { name: /search songs/i })
    await search.fill('207')
    await expect(row(carol.denumire)).toHaveCount(0)
    await expect(row(otherBook.denumire)).toBeVisible()
    await search.fill('')
  })

  await test.step('a theme leaves only its songs, and "all" picks only them', async () => {
    await page.getByRole('button', { name: 'All books and themes' }).click()
    await page.getByText('Colinde (1)').click()
    await page.keyboard.press('Escape')
    await expect(row(otherBook.denumire)).toHaveCount(0)
    await expect(row(carol.denumire)).toBeVisible()
    await page.getByRole('checkbox', { name: 'Select all songs' }).check()
    // The linked song's new version stays waiting.
    await page
      .getByRole('checkbox', { name: `013 - ${known.denumire}` })
      .uncheck()
    await page.getByRole('button', { name: /Import/ }).click()
    await expect(row(carol.denumire)).toHaveCount(0)
  })
  await context.close()

  // Tagged with its theme, so the library filters by it, and linked.
  const [imported] = await songsTitled(carol.denumire)
  expect(imported).toBeTruthy()
  const { data: song } = await (
    await api.get(`/api/songs/${imported?.id}`)
  ).json()
  expect(song.tags.map((t: { name: string }) => t.name)).toEqual(['Colinde'])
  expect(song.theme).toBe('Colinde')
  // Not the other book's song of a title the church has: it was not picked.
  expect(await songsTitled(otherBook.denumire)).toEqual([])
})

test('without approval, the default, it adds what is new, updates what is linked and doubles nothing', async () => {
  await setAutoUpdate(api, true)
  // Nothing changed at the source: only its index is downloaded.
  let check: unknown
  const downloads = await downloadsOf(async () => {
    check = await checkSource(api, SOURCE)
  })
  expect(downloads).toEqual([INDEX])
  expect(check).toMatchObject({
    imported: 2,
    updated: 1,
    newCount: 0,
    changedCount: 0,
  })
  // Each of the site's songs once: the picked one, the linked one, and the
  // two added now, one of them another book's song under the same title.
  const ids = (await sourceSongs(server)).map((song) => song.source_song_id)
  expect(ids.sort()).toEqual(
    [known, otherBook, carol, version].map((song) => song.id),
  )
  const { data: linked } = await (
    await api.get(`/api/songs/${linkedId}`)
  ).json()
  expect(linked.slides[0].content).toContain('în veci')
  expect(await lackingSongs()).toEqual([])
})

test('a song deleted here is not added back when the site changes it, and only its file is downloaded', async () => {
  const [song] = await songsTitled(carol.denumire)
  expect((await api.delete(`/api/songs/${song?.id}`)).ok()).toBe(true)
  const changed = await publishSite(
    onSite.map((s) =>
      s.id === carol.id ? { ...s, descriere: `${s.descriere} de munte` } : s,
    ),
  )
  expect(changed).toHaveLength(1)

  let check: unknown
  const downloads = await downloadsOf(async () => {
    check = await checkSource(api, SOURCE)
  })
  expect(downloads).toEqual([INDEX, ...changed])
  expect(check).toMatchObject({ imported: 0, updated: 0 })
  expect(await songsTitled(carol.denumire)).toHaveLength(0)
  expect((await lackingSongs()).map((s) => s.title)).toEqual([carol.denumire])
})

test('a file that cannot be downloaded leaves the library as it is, and the next check gets only what is missing', async () => {
  const added = [
    siteSong('21', LAUDELE, '21', `Izvor ${tag}`, `${tag} apa curge lin`),
    siteSong('22', LAUDELE, '22', `Harpa ${tag}`, `${tag} corzile vibrau tot`),
    siteSong(
      '23',
      LAUDELE,
      '23',
      `Corabia ${tag}`,
      `${tag} valurile urcau mereu`,
    ),
  ]
  const files = await publishSite([...onSite, ...added])
  expect(files).toHaveLength(added.length)
  const broken = files.at(-1) as string
  tap.statuses.set(broken, 503)

  const failed = (await checkSource(api, SOURCE)) as { error?: string }
  expect(failed.error).toContain('503')
  expect(await songsTitled(versionTitle)).toHaveLength(1)
  expect((await api.get('/api/songs')).ok()).toBe(true)

  tap.statuses.clear()
  const downloads = await downloadsOf(() => checkSource(api, SOURCE))
  expect(downloads).toEqual([INDEX, broken])
  for (const song of added) {
    expect(await songsTitled(song.denumire)).toHaveLength(1)
  }
})

test('turned off in Settings it is not checked, also after a restart; turned on it syncs by itself', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  const sourceSwitch = page.getByRole('switch', { name: 'Cântări Creștine' })
  const failure = page.getByText(/Couldn’t download the songs/)
  tap.statuses.set(INDEX, 503)
  await checkSource(api, SOURCE)
  tap.statuses.clear()
  await page.goto(SETTINGS)
  await expect(sourceSwitch).toBeChecked()
  await expect(failure).toContainText('503')
  await sourceSwitch.click()
  await expect(sourceSwitch).not.toBeChecked()
  // One turned off is not tried again, so its last error goes with it.
  await expect(failure).toHaveCount(0)
  await expect
    .poll(async () => (await updatesState()).offSourceIds)
    .toEqual([SOURCE])

  await server.stop()
  await server.start(serverEnv('false'))
  const late = siteSong(
    '31',
    LAUDELE,
    '31',
    `Clopot ${tag}`,
    `${tag} sunetul se aude departe`,
  )
  await publishSite([...onSite, late])
  const downloads = await downloadsOf(async () => {
    // Every source, however lately it was checked.
    const run = await api.post('/api/song-sources/updates/run', { data: {} })
    expect(run.status()).toBe(202)
    await expect
      .poll(() => server.log, { timeout: 60_000 })
      .toMatch(/Checked \d+ sources/)
  })
  expect(downloads).toEqual([])

  await page.goto(SETTINGS)
  await expect(sourceSwitch).not.toBeChecked()
  await sourceSwitch.click()
  await expect
    .poll(() => songsTitled(late.denumire), { timeout: 60_000 })
    .toHaveLength(1)
  await context.close()
})

test('a new install syncs it by itself, waits while something is projected and goes on where it stopped', async () => {
  const second = new ExtraServer(601)
  let guest: APIRequestContext | undefined
  try {
    const files = ((await readIndex()) as SongIndex).shards.map(
      (shard) => shard.name,
    )
    const [first, held] = files as [string, string]
    tap.holdBack = new RegExp(held)
    const from = tap.asked.length
    const timesRead = (name: string) =>
      tap.asked.slice(from).filter((asked) => asked === name).length
    await second.start(serverEnv('300'))
    guest = await second.adminRequest()
    // The first file is compared once the next one is asked for.
    await expect
      .poll(() => tap.asked.slice(from), { timeout: 60_000 })
      .toContain(held)

    // Something goes on the projector in the middle of the first sync.
    const song = await guest.post('/api/songs/batch', {
      data: {
        songs: [
          {
            title: `Proiectata ${tag}`,
            slides: [{ content: '<p>Pe ecran</p>', sortOrder: 0 }],
          },
        ],
      },
    })
    const songId = (await song.json()).data.songIds[0]
    const project = () =>
      guest?.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
    expect((await project())?.ok()).toBe(true)
    tap.release()
    await expect
      .poll(() => second.log, { timeout: 60_000 })
      .toContain('A service is live')
    expect(await sourceSongs(second)).toEqual([])

    // The computer restarts, the projector is empty: the sync goes on.
    await second.stop()
    await second.start(serverEnv('300'))
    await guest.post('/api/presentation/clear-temporary')
    await expect
      .poll(async () => (await sourceSongs(second)).length, { timeout: 60_000 })
      .toBeGreaterThan(files.length - 2)
    expect(timesRead(first)).toBe(1)

    // The same songs on two computers are the same songs, so syncing the
    // two merges them.
    const here = new Map(
      (await sourceSongs(server)).map((s) => [s.source_song_id, s.uuid]),
    )
    const both = (await sourceSongs(second)).filter((s) =>
      ['14', '21', '22', '23', '31'].includes(s.source_song_id),
    )
    expect(both).toHaveLength(5)
    for (const { source_song_id, uuid } of both) {
      expect(uuid).toBe(here.get(source_song_id))
    }
  } finally {
    tap.release()
    await guest?.dispose()
    await second.dispose()
  }
})

test('on a phone, thousands of songs are drawn a screen at a time', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  const songs = Array.from({ length: 3000 }, (_, i) => ({
    id: `many-${i}`,
    title: `Song ${i} ${tag}`,
    sourceFilename: null,
    hymnNumber: String(i),
    book: 'Many',
    theme: null,
    verdict: 'new',
  }))
  await page.route(`**/api/song-sources/${SOURCE}/lacking`, (route) =>
    route.fulfill({ json: { data: songs } }),
  )
  await page.goto('/songs/discover')

  const rows = page.locator('[data-index]')
  await expect(rows.first()).toContainText(`Song 0 ${tag}`)
  expect(await rows.count()).toBeLessThan(100)
  await context.close()
})
