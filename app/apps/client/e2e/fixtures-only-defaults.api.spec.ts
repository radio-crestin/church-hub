import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { sanitizeSettingValue } from '../../server/src/db/fixtures/sanitize-setting-value'
import type { ScreenFixture } from '../../server/src/db/fixtures/screen-fixture'

/**
 * A new install starts with defaults only (T-114): nothing the tests made
 * and nothing of the machine the fixtures were dumped from.
 * - Songs: one e2e song had reached them, "E2E Unique Song …" with its
 *   "API test verse 1"; installs that got it lose it on their next start.
 * - Settings: our MIDI live shortcuts, kiosk settings and WhatsApp sidebar
 *   link had reached them; a dump now leaves them out.
 * - Screens: a dump dropped which screen is the preview and which close on
 *   Escape; it now writes every field the seed reads.
 * - Songs: the church PC's folder paths, keys, play counts and edit marks
 *   had reached them; a dump now leaves them out.
 */

const SONGS_FIXTURE = fileURLToPath(
  new URL('../../server/src/db/fixtures/default-songs.json', import.meta.url),
)

const SEEDED_TEST_SONG = 'E2E Unique Song 1779869811190 e9b5ambhv9n'

const APP_DIR = fileURLToPath(new URL('../../..', import.meta.url))

/** `bun run fixtures` on a database, into a folder outside the repo. */
function dumpFixtures(databasePath: string, outDir: string) {
  execFileSync(
    process.platform === 'win32' ? 'bun.exe' : 'bun',
    ['run', 'apps/server/src/db/fixtures/dump-fixtures.ts', '--out', outDir],
    {
      cwd: APP_DIR,
      env: { ...process.env, DATABASE_PATH: databasePath },
      stdio: 'pipe',
      timeout: 120_000,
    },
  )
}

// The names e2e specs give what they create ("E2E Unique Song 17…"), and
// the lyrics of the API spec's song.
const TEST_CONTENT = /\be2e\b|\bAPI test\b/i

interface SongFixture {
  title: string
  slides: { content: string }[]
}

/** The e2e songs a search finds (it also returns loose matches). */
async function findTestSongs(api: APIRequestContext, q: string) {
  const res = await api.get(`/api/songs/search?q=${encodeURIComponent(q)}`)
  expect(res.ok()).toBe(true)
  return ((await res.json()).data as { title: string }[])
    .map((song) => song.title)
    .filter((title) => TEST_CONTENT.test(title))
}

test('the shipped fixtures hold no e2e song and nothing of one machine', async ({}) => {
  await test.step('the shipped songs have no e2e song', async () => {
    const songs = JSON.parse(
      readFileSync(SONGS_FIXTURE, 'utf8'),
    ) as SongFixture[]
    expect(songs.length).toBeGreaterThan(0)

    const testSongs = songs
      .filter(
        (song) =>
          TEST_CONTENT.test(song.title) ||
          song.slides.some((slide) => TEST_CONTENT.test(slide.content)),
      )
      .map((song) => song.title)
    expect(testSongs).toEqual([])
  })
  await test.step('the shipped songs carry nothing of the machine they were dumped from', async () => {
    const songs = JSON.parse(readFileSync(SONGS_FIXTURE, 'utf8')) as Record<
      string,
      unknown
    >[]
    const installFields = songs.flatMap((song) =>
      INSTALL_FIELDS.filter((field) => field in song),
    )
    expect([...new Set(installFields)]).toEqual([])
    const folderPaths = songs
      .map((song) => song.sourceFilename)
      .filter((name) => typeof name === 'string' && /[\\/]/.test(name))
    expect(folderPaths).toEqual([])
  })
  await test.step("a dump leaves one machine's own setup out", async () => {
    const shortcuts = JSON.stringify({
      actions: { startLive: { shortcuts: ['midi:note_on:40'], enabled: true } },
    })
    expect(sanitizeSettingValue('global_keyboard_shortcuts', shortcuts)).toBe(
      null,
    )
    expect(sanitizeSettingValue('kiosk_mode_enabled', 'true')).toBe(null)

    const sidebar = JSON.stringify({
      version: 2,
      items: [
        { id: 'songs', type: 'builtin', order: 0 },
        {
          id: 'custom_1',
          type: 'custom',
          url: 'https://web.whatsapp.com/',
          order: 1,
        },
      ],
    })
    const dumped = JSON.parse(
      sanitizeSettingValue('sidebar_configuration', sidebar) ?? '{}',
    ) as { items: SidebarItem[] }
    expect(dumped.items.map((item) => item.id)).toEqual(['songs'])
  })
})

/** Song fields that are one install's own: its keys, plays and edits. */
const INSTALL_FIELDS = [
  'keyLine',
  'presentationCount',
  'lastPresentedAt',
  'lastManualEdit',
]

// One machine's own setup, never a default.
const OWN_SETUP_KEYS = [
  'global_keyboard_shortcuts',
  'kiosk_mode_enabled',
  'kiosk_startup_page',
]

interface SidebarItem {
  id: string
  type: string
}

test.describe('installs', () => {
  test.describe.configure({ mode: 'serial', timeout: 600_000 })

  let server: ExtraServer

  test.beforeAll(async () => {
    server = new ExtraServer()
    await server.start()
  })

  test.afterAll(async () => {
    await server?.dispose()
  })

  test("installs drop e2e songs and machine setup, and keep each screen's flags", async ({}) => {
    await test.step('a fresh install finds no e2e song', async () => {
      const api = await server.adminRequest()
      expect(await findTestSongs(api, 'E2E Unique Song')).toEqual([])
    })
    await test.step('a fresh install starts with none of our own setup', async () => {
      const api = await server.adminRequest()
      const res = await api.get('/api/settings/app_settings')
      expect(res.ok()).toBe(true)
      const settings = (await res.json()).data as {
        key: string
        value: string
      }[]

      const keys = settings.map((setting) => setting.key)
      for (const key of OWN_SETUP_KEYS) expect(keys).not.toContain(key)

      const sidebar = settings.find((s) => s.key === 'sidebar_configuration')
      const items = (
        JSON.parse(sidebar?.value ?? '{}') as { items: SidebarItem[] }
      ).items
      expect(items.length).toBeGreaterThan(0)
      expect(items.filter((item) => item.type === 'custom')).toEqual([])
    })
    await test.step('an install that got the e2e song loses it on its next start', async () => {
      let api = await server.adminRequest()
      // The API cleans digits out of titles, so the seeded title is set below.
      const created = await api.post('/api/songs', {
        data: {
          title: 'Seeded test song',
          slides: [{ content: '<p>API test verse 1</p>', sortOrder: 0 }],
        },
      })
      expect(created.status()).toBe(201)
      const id = (await created.json()).data.id as number

      // As an install seeded from the older default songs has it.
      await server.stop()
      const db = new DatabaseSync(server.databasePath)
      try {
        db.prepare('UPDATE songs SET title = ? WHERE id = ?').run(
          SEEDED_TEST_SONG,
          id,
        )
      } finally {
        db.close()
      }
      await server.start()
      api = await server.adminRequest()

      expect((await api.get(`/api/songs/${id}`)).status()).toBe(404)
      expect(await findTestSongs(api, 'E2E Unique Song')).toEqual([])
    })
    await test.step("a dump keeps each screen's flags: the preview screen, close on Escape", async () => {
      const api = await server.adminRequest()
      const screens = (await (await api.get('/api/screens')).json()).data as {
        id: number
        name: string
        type: string
        isPreviewScreen: boolean
      }[]
      const main = screens.find((screen) => screen.isPreviewScreen)
      expect(main, 'a fresh install has a preview screen').toBeTruthy()
      const saved = await api.post('/api/screens', {
        data: {
          id: main!.id,
          name: main!.name,
          type: main!.type,
          closeOnEscape: true,
        },
      })
      expect(saved.ok()).toBe(true)
      await server.stop()

      const outDir = makeTempDir('church-hub-fixtures-')
      try {
        dumpFixtures(server.databasePath, outDir)
        const dumped = JSON.parse(
          readFileSync(join(outDir, 'default-screens.json'), 'utf8'),
        ) as ScreenFixture[]
        expect(dumped).toHaveLength(screens.length)
        expect(dumped.find((screen) => screen.name === main!.name)).toEqual({
          name: main!.name,
          type: main!.type,
          isActive: expect.any(Boolean),
          openMode: expect.any(String),
          isFullscreen: expect.any(Boolean),
          closeOnEscape: true,
          alwaysOnTop: true,
          isPreviewScreen: true,
          openOnStartup: true,
          showChords: false,
          sortOrder: expect.any(Number),
        })
        expect(
          dumped.filter((screen) => screen.isPreviewScreen).map((s) => s.name),
        ).toEqual([main!.name])
      } finally {
        removeTempDir(outDir)
      }
    })
  })
})
