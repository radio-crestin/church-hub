import { buildLibrary, type LibraryManifest } from '@church-hub/song-formats'
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { asOlderVersion } from './helpers/as-older-version'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { withDatabase } from './helpers/plain-secrets'
import {
  publishResurseCrestine,
  resurseCrestineFile,
} from './helpers/resurse-crestine-release'
import { checkSource, openSongXml } from './helpers/song-folder-source'
import { SYNC_BUCKET, SyncService } from './helpers/sync-service'

/**
 * The list of song libraries (CH-389): Church Hub's own sources first, with
 * how many songs each has and whether it is on, then the ones other churches
 * share. An install updated from a version that lacked some of the default
 * sources' data gets it by a migration, which adds nothing twice and leaves
 * a source the church turned off off.
 */

const NEIGHBOUR = 'NeighbourChurch-lib'
const NEIGHBOUR_NAME = 'Cântările bisericii vecine'
const CATEGORY = 'Cântări Creștine'

const s3 = new FakeS3()
const service = new SyncService()
const pc = new ExtraServer()
let api: APIRequestContext
let context: BrowserContext
let page: Page

const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${s3.endpoint}/song-sources`,
  CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
  CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
})

const libraryKey = (path: string) => `/${SYNC_BUCKET}/libraries/${path}`

/** Another church's library, and the catalog, which has one of ours too. */
async function publishCatalog(): Promise<void> {
  const lyrics = 'Vecinii cântă dimineața'
  const { manifest, shards } = await buildLibrary(
    {
      sourceId: NEIGHBOUR,
      name: NEIGHBOUR_NAME,
      categoryName: NEIGHBOUR_NAME,
      listed: true,
      publisher: 'Biserica vecină',
    },
    [
      {
        id: 'n1',
        title: 'Dimineața',
        xml: openSongXml('Dimineața', [lyrics]),
        lyrics: [lyrics],
      },
    ],
  )
  for (const [path, bytes] of shards) {
    s3.objects.set(libraryKey(`${NEIGHBOUR}/${path}`), Buffer.from(bytes))
  }
  const json = (value: LibraryManifest | object) =>
    Buffer.from(JSON.stringify(value))
  s3.objects.set(libraryKey(`${NEIGHBOUR}/manifest.json`), json(manifest))
  const updatedAt = new Date().toISOString()
  s3.objects.set(
    libraryKey('catalog.json'),
    json({
      format: 'church-hub-library-catalog',
      version: 1,
      libraries: [
        {
          sourceId: 'bcev-baicoi',
          name: 'BCEV Baicoi',
          publisher: 'Church Hub',
          songCount: 2198,
          updatedAt,
        },
        {
          sourceId: NEIGHBOUR,
          name: NEIGHBOUR_NAME,
          publisher: 'Biserica vecină',
          songCount: 1,
          updatedAt,
        },
      ],
    }),
  )
}

const rows = () => page.getByTestId('song-libraries').getByRole('listitem')
const row = (id: string) => page.getByTestId(`song-library-${id}`)

/** Each default category's rows, and the songs from Resurse Creștine. */
const savedData = () =>
  withDatabase(pc.databasePath, (db) => ({
    categories: (
      db.prepare('SELECT name FROM song_categories ORDER BY name').all() as {
        name: string
      }[]
    ).map(({ name }) => name),
    songs: (
      db
        .prepare('SELECT COUNT(*) AS n FROM songs WHERE source_id = ?')
        .get('resurse-crestine') as { n: number }
    ).n,
  }))

async function openLibraries(language: 'en' | 'ro') {
  await setAppLanguage(page, language)
  await page.goto('/settings/songs/get-songs')
}

test.describe.configure({ mode: 'serial', timeout: 300_000 })

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  await s3.start()
  await service.start(s3.endpoint)
  await publishCatalog()
  await pc.start(pcEnv())
  api = await pc.adminRequest()
  context = await browser.newContext({
    baseURL: pc.baseURL,
    storageState: await api.storageState(),
  })
  page = await context.newPage()
})

test.afterAll(async () => {
  await context?.close()
  await api?.dispose()
  await pc.dispose()
  await service.dispose()
  await s3.stop()
})

test('a new installation lists every default library first, then the ones other churches share', async () => {
  await openLibraries('en')
  // One of ours in the public catalog too is not listed twice.
  await expect(rows()).toHaveCount(4)
  await expect(rows()).toContainText([
    /^Resurse CreștineIncluded with Church Hub · 25,967 songs/,
    /^BCEV BăicoiIncluded with Church Hub · 2,198 songs/,
    /^Cântări CreștineIncluded with Church Hub · 31,410 songs/,
    new RegExp(`^${NEIGHBOUR_NAME}Biserica vecină · 1 song`),
  ])
  for (const name of ['Resurse Creștine', 'BCEV Băicoi', CATEGORY]) {
    await expect(page.getByRole('switch', { name })).toBeChecked()
  }
  expect(savedData().categories).toContain(CATEGORY)

  // Added, it is a library of this church's, on like the others.
  await page.getByRole('button', { name: `Add ${NEIGHBOUR_NAME}` }).click()
  await expect(page.getByRole('switch', { name: NEIGHBOUR_NAME })).toBeChecked()
  await expect(rows()).toHaveCount(4)
  await expect(row(`library-${NEIGHBOUR}`)).toContainText(
    'Biserica vecină · 1 song',
  )

  await openLibraries('ro')
  await expect(row('resurse-crestine')).toContainText(
    'Inclusă în Church Hub · 25.967 de cântări',
  )
})

test('a check counts the songs a library has now', async () => {
  publishResurseCrestine(
    s3,
    await resurseCrestineFile('one', ['prima cântare', 'a doua cântare']),
    'one',
  )
  const { newCount, imported } = await checkSource(api, 'resurse-crestine')
  expect(newCount + imported).toBe(2)
  await openLibraries('en')
  await expect(row('resurse-crestine')).toContainText('2 songs')
})

test('the default libraries show when the shared ones cannot be loaded', async () => {
  s3.statuses.set(libraryKey('catalog.json'), 500)
  await openLibraries('en')
  await expect(
    page.getByText('Couldn’t load other churches’ libraries.'),
  ).toBeVisible({ timeout: 30_000 })
  await expect(rows()).toHaveCount(4)
  s3.statuses.clear()
})

test('an updated installation gets what it lacked, no song twice, and keeps a library turned off off', async () => {
  await openLibraries('en')
  const baicoi = page.getByRole('switch', { name: 'BCEV Băicoi' })
  await baicoi.click()
  await expect(baicoi).not.toBeChecked()
  const before = savedData()

  // As v0.1.118 left it: without the category of the newest default source.
  await pc.stop()
  withDatabase(pc.databasePath, (db) =>
    asOlderVersion(db, () => {
      db.prepare('DELETE FROM song_categories WHERE name = ?').run(CATEGORY)
      db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(
        `song_category:${CATEGORY}`,
      )
    }),
  )
  expect(savedData().categories).not.toContain(CATEGORY)
  await pc.start(pcEnv())
  expect(savedData()).toEqual(before)
  await checkSource(api, 'resurse-crestine')
  expect(savedData()).toEqual(before)

  await openLibraries('en')
  await expect(rows()).toHaveCount(4)
  await expect(baicoi).not.toBeChecked()
  await expect(page.getByRole('switch', { name: CATEGORY })).toBeChecked()

  // The church deletes the category: the next start does not bring it back.
  const { data } = await (await api.get('/api/categories')).json()
  const { id } = (data as { id: number; name: string }[]).find(
    ({ name }) => name === CATEGORY,
  ) as { id: number }
  expect((await api.delete(`/api/categories/${id}`)).ok()).toBe(true)
  await pc.stop()
  await pc.start(pcEnv())
  expect(savedData().categories).not.toContain(CATEGORY)
})
