import { execFile } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { checkSource } from './helpers/song-folder-source'

/**
 * Cântări Creștine: every song on cantaricrestine.ro as one source, by book
 * and theme. A script reads the whole site into one song file, or writes
 * nothing; the app offers its songs without ever adding them on its own, and
 * the songs imported from the two books it replaced stay linked to it.
 */

const SOURCE = 'cantari-crestine'
const SERVER_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../server')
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
const silent = siteSong('15', LAUDELE, '14', `Fara versuri ${tag}`, '')
const SITE = [known, otherBook, carol, version, silent]

let site: Server
/** What the site says it has: more than it gives when its answer is not whole. */
let siteTotal = SITE.length
let out: string
let s3: FakeS3
let server: ExtraServer
let api: APIRequestContext
/** The library's song from the replaced book. */
let linkedId: number

/** Runs the archive script against the stand-in site; its exit code and output. */
function buildArchive(minSongs = 1): Promise<{ code: number; log: string }> {
  const { port } = site.address() as AddressInfo
  return new Promise((resolve) => {
    execFile(
      'bun',
      ['scripts/build-cantari-crestine-archive.ts', out],
      {
        cwd: SERVER_DIR,
        timeout: 60_000,
        env: {
          ...process.env,
          CANTARI_CRESTINE_API_URL: `http://127.0.0.1:${port}/api.php`,
          CANTARI_CRESTINE_MIN_SONGS: String(minSongs),
        },
      },
      (error, stdout, stderr) =>
        resolve({ code: error ? 1 : 0, log: stdout + stderr }),
    )
  })
}

const file = (name: string) => readFileSync(join(out, name))

/** Publishes the built files to the stand-in release, as the workflow does. */
function publish() {
  for (const name of [`${SOURCE}.chsongs`, `${SOURCE}.chsongs.sha256`]) {
    s3.objects.set(`/song-sources/${name}`, file(name))
  }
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

const listed = [
  {
    title: otherBook.denumire,
    book: 'Cântările Evangheliei (Cartea roșie)',
    theme: null,
    hymnNumber: '207',
  },
  { title: carol.denumire, book: null, theme: 'Colinde', hymnNumber: null },
  { title: `Pe cale ${tag} (v2)`, book: null, theme: null, hymnNumber: null },
]

test.describe.configure({ mode: 'serial', timeout: 300_000 })

test.beforeAll(async () => {
  test.setTimeout(300_000)
  out = mkdtempSync(join(tmpdir(), 'cantari-crestine-'))
  // Two songs a page, like the site's own pages of 5,000.
  site = createServer((req, res) => {
    const page = Number(
      new URL(req.url ?? '', 'http://site').searchParams.get('pagina'),
    )
    const songs = SITE.slice((page - 1) * 2, page * 2)
    res.setHeader('content-type', 'application/json')
    res.end(
      JSON.stringify({
        paginatie: { total_rezultate: String(siteTotal), total_pagini: 3 },
        rezultate: Object.fromEntries(songs.map((song) => [song.id, song])),
      }),
    )
  })
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve))
  s3 = new FakeS3()
  await s3.start()
  server = new ExtraServer()
  await server.start({
    CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${s3.endpoint}/song-sources`,
    CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
    CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
  })
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await s3?.stop()
  site?.close()
  rmSync(out, { recursive: true, force: true })
})

test('the archive holds the whole site, and an answer that is not whole changes nothing', async () => {
  siteTotal = SITE.length + 1
  const partial = await buildArchive()
  expect(partial.code).toBe(1)
  expect(partial.log).toContain('but the site has 6')
  expect(readdirSync(out)).toEqual([])
  siteTotal = SITE.length

  const built = await buildArchive()
  expect(built.log).toContain("4 songs of the site's 5")
  expect(built.code).toBe(0)
  const before = file(`${SOURCE}.chsongs`)

  // Far fewer songs than the site has: the good copy stays.
  const tooFew = await buildArchive(100)
  expect(tooFew.code).toBe(1)
  expect(file(`${SOURCE}.chsongs`).equals(before)).toBe(true)
  expect(existsSync(join(out, `${SOURCE}-opensong.zip`))).toBe(true)
})

test('its songs are offered by book, never added on their own, and known ones stay linked', async () => {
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

  const { data: sources } = await (await api.get('/api/song-sources')).json()
  const ids = sources.map((source: { id: string }) => source.id)
  expect(ids).toContain(SOURCE)
  expect(ids).not.toContain('laudele-domnului')
  expect(ids).not.toContain('pe-drumul-credintei')

  publish()
  // Syncing without approval is on, and still adds none of them.
  const check = await checkSource(api, SOURCE)
  expect(check).toMatchObject({ imported: 0, updated: 1, newCount: 0 })
  expect(await songsTitled(carol.denumire)).toHaveLength(0)
  const { data: imported } = await before.json()
  const { data: linked } = await (
    await api.get(`/api/songs/${imported.songIds[0]}`)
  ).json()
  expect(linked.slides[0].content).toContain('în veci')
  linkedId = imported.songIds[0]

  // The linked song is not offered; another book's song of the same title is.
  expect(await lackingSongs()).toEqual(
    listed.map((song) => expect.objectContaining(song)),
  )
})

test('a refresh that fails keeps the songs of the last good one', async () => {
  // The upload caught half-way: the new checksum, the old file.
  s3.objects.set(
    `/song-sources/${SOURCE}.chsongs.sha256`,
    Buffer.from('another\n'),
  )
  const failed = (await checkSource(api, SOURCE)) as { error?: string }
  expect(failed.error).toContain('does not match its checksum')
  expect(await lackingSongs()).toHaveLength(listed.length)
  publish()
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
  // Not the other book's song of that title: it was not picked.
  expect((await songsTitled(otherBook.denumire)).map((s) => s.id)).toEqual([
    linkedId,
  ])
  const again = await checkSource(api, SOURCE)
  expect(again).toMatchObject({ imported: 0, changedCount: 0 })
  expect((await lackingSongs()).map((s) => s.title)).toEqual([
    otherBook.denumire,
    `Pe cale ${tag} (v2)`,
  ])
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
