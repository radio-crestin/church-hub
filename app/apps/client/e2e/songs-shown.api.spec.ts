import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { answerOf } from './helpers/heavy-work/answer-of'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import type { SongsShownPage } from '../../server/src/service/songs-shown/types'

/**
 * CH-482: the history of the songs shown on the screens. Every song that goes
 * up is in it with its time, and nothing but Clear ever empties it: not a
 * close, an update or a crash of the app, nor a song leaving the library.
 */

const DAY = 24 * 60 * 60
const RESTORE = join(
  import.meta.dirname,
  '../../../scripts/restore-songs-shown.ts',
)
const now = () => Math.floor(Date.now() / 1000)

test.describe
  .serial('The history of songs shown', () => {
    test.setTimeout(300_000)

    const server = new ExtraServer()
    let api: APIRequestContext
    const songs: Record<string, number> = {}

    const history = async (query = '') =>
      answerOf<SongsShownPage>(await api.get(`/api/songs-shown${query}`))
    const titles = async (query = '') =>
      (await history(query)).items.map(({ title }) => title)
    const show = async (title: string) => {
      const shown = await api.post('/api/presentation/temporary-song', {
        data: { songId: songs[title], slideIndex: 0 },
      })
      expect(shown.ok(), await shown.text()).toBe(true)
    }
    const stopShowing = async () =>
      expect((await api.post('/api/presentation/clear-temporary')).ok()).toBe(
        true,
      )
    /** The rows themselves, with the server stopped. */
    const inDatabase = (work: (db: DatabaseSync) => void) => {
      const db = new DatabaseSync(server.databasePath)
      try {
        work(db)
      } finally {
        db.close()
      }
    }
    const start = async () => {
      await server.start()
      api = await server.adminRequest()
    }

    test.beforeAll(async () => {
      await start()
      for (const title of ['E2E Slavă Ție', 'E2E Aleluia', 'E2E Osana']) {
        const { id } = await answerOf<{ id: number }>(
          await api.post('/api/songs', {
            data: { title, slides: [{ content: title, sortOrder: 0 }] },
          }),
        )
        songs[title] = id
      }
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.stop()
    })

    test('each song shown is in it with its time, newest first; hidden and shown again it is one showing', async () => {
      const before = Date.now()
      await show('E2E Slavă Ție')
      await show('E2E Aleluia')
      await show('E2E Slavă Ție')
      await expect
        .poll(() => titles())
        .toEqual(['E2E Slavă Ție', 'E2E Aleluia', 'E2E Slavă Ție'])

      await stopShowing()
      await show('E2E Slavă Ție')
      await show('E2E Osana')
      await expect
        .poll(() => titles())
        .toEqual(['E2E Osana', 'E2E Slavă Ție', 'E2E Aleluia', 'E2E Slavă Ție'])

      const { items, total } = await history()
      expect(total).toBe(4)
      expect(items[0].songId).toBe(songs['E2E Osana'])
      for (const { shownAt } of items) {
        expect(shownAt).toBeGreaterThan(before - 2_000)
        expect(shownAt).toBeLessThan(Date.now() + 60_000)
      }
    })

    test('closing the app, a crash and a start leave it whole', async () => {
      const before = await history()
      await server.stop()
      await start()
      expect(await history()).toEqual(before)

      await server.stop('SIDECAR RESTART')
      await start()
      expect(await history()).toEqual(before)

      await server.crash()
      await start()
      expect(await history()).toEqual(before)
    })

    test('a search finds a title without its diacritics, and a long history comes in pages, each entry once', async () => {
      expect(await titles('?search=slava+tie')).toEqual([
        'E2E Slavă Ție',
        'E2E Slavă Ție',
      ])
      expect((await history('?search=nothing')).total).toBe(0)

      await server.stop()
      const evening = now() - 30 * DAY
      inDatabase((db) => {
        const add = db.prepare(
          'INSERT INTO songs_shown (song_uuid, title, shown_at) VALUES (?, ?, ?)',
        )
        // Some in the same second, as rows put back from old databases can be.
        for (let i = 0; i < 120; i++)
          add.run(`e2e-${i}`, `E2E Old ${i}`, evening - Math.floor(i / 3))
      })
      await start()

      for (const search of ['', 'search=e2e+old&']) {
        const seen: number[] = []
        let next: string | null = ''
        let total = 0
        while (next !== null) {
          const page: SongsShownPage = await history(
            `?${search}${next && `after=${next}`}`,
          )
          seen.push(...page.items.map(({ id }) => id))
          next = page.next
          total = page.total
        }
        expect(total).toBe(search ? 120 : 124)
        expect(seen).toHaveLength(total)
        expect(new Set(seen).size).toBe(total)
      }
    })

    test('taking only the settings of another database leaves it as it was', async () => {
      const before = await history()
      const folder = makeTempDir('songs-shown-import')
      try {
        const other = join(folder, 'other.sqlite')
        const exported = await api.post('/api/database/export', {
          data: { destinationPath: other },
        })
        expect(exported.ok(), await exported.text()).toBe(true)
        const db = new DatabaseSync(other)
        db.exec(`UPDATE songs_shown SET title = 'E2E Another church'`)
        db.exec('DELETE FROM songs_shown WHERE id % 2 = 0')
        db.close()

        const imported = await api.post('/api/database/import', {
          data: {
            sourcePath: other,
            options: {
              songs: false,
              bible: false,
              schedules: false,
              configurations: true,
            },
          },
        })
        expect(imported.ok(), await imported.text()).toBe(true)
      } finally {
        removeTempDir(folder)
      }
      // The settings of the same church: this session is still signed in.
      expect(await history()).toEqual(before)
    })

    test('a song deleted from the library stays in it, by the title it had', async () => {
      expect(
        (await api.delete(`/api/songs/${songs['E2E Aleluia']}`)).ok(),
      ).toBe(true)
      const { items } = await history('?search=aleluia')
      expect(items).toHaveLength(1)
      expect(items[0]).toMatchObject({ songId: null, title: 'E2E Aleluia' })
    })

    test('the same song at the next service is another showing, though the app stayed on and the screens were never cleared', async () => {
      const osana = async () => (await history('?search=osana')).total
      const post = async (path: string, data: object = {}) =>
        expect((await api.post(path, { data })).ok()).toBe(true)
      /** As if the hours between two services went by, the server still on. */
      const laterThatDay = () =>
        inDatabase((db) => {
          db.exec('PRAGMA busy_timeout = 10000')
          db.exec('UPDATE songs_shown SET shown_at = shown_at - 4 * 60 * 60')
        })

      await show('E2E Slavă Ție')
      await show('E2E Osana')
      await expect.poll(() => titles()).toContain('E2E Osana')
      let shown = await osana()
      const goneBy = {
        hidden: () => post('/api/presentation/clear'),
        'behind a verse': () =>
          post('/api/presentation/temporary-bible', {
            verseId: 1,
            reference: 'E2E 1:1',
            text: 'E2E',
            translationAbbreviation: 'E2E',
            bookName: 'E2E',
            translationId: 1,
            bookId: 1,
            bookCode: 'GEN',
            chapter: 1,
            currentVerseIndex: 0,
          }),
      }
      for (const [how, leave] of Object.entries(goneBy)) {
        await leave()
        await laterThatDay()
        await show('E2E Osana')
        await expect.poll(osana, `shown again after ${how}`).toBe(++shown)
      }
      await stopShowing()
    })

    test('the first start after the update puts in when each song was shown last, and nothing made up', async () => {
      const lastSunday = now() - 4 * DAY
      const longAgo = now() - 200 * DAY
      await server.stop()
      inDatabase((db) => {
        // As the version before left it.
        db.exec('DROP TABLE songs_shown')
        db.exec('UPDATE songs SET last_presented_at = NULL')
        const shown = db.prepare(
          'UPDATE songs SET last_presented_at = ?, presentation_count = 9 WHERE id = ?',
        )
        shown.run(lastSunday, songs['E2E Osana'])
        shown.run(longAgo, songs['E2E Slavă Ție'])
      })
      await start()

      const { items, total } = await history()
      expect(total).toBe(2)
      expect(items.map(({ title, shownAt }) => [title, shownAt])).toEqual([
        ['E2E Osana', lastSunday * 1000],
        ['E2E Slavă Ție', longAgo * 1000],
      ])
      // Cleared, they stay gone: at the next start, and after the settings
      // are reset too.
      expect((await api.delete('/api/songs-shown')).ok()).toBe(true)
      await server.stop()
      await start()
      expect((await history()).total).toBe(0)
      const reset = await api.post('/api/database/factory-reset', { data: {} })
      expect(reset.ok(), await reset.text()).toBe(true)
      await server.stop()
      await start()
      expect((await history()).total).toBe(0)
    })

    test('older showings go in once each, by the song they were of, and nothing is guessed or changed', async () => {
      for (const title of ['E2E Twin', 'E2E Twin', 'E2E Bucurați-vă']) {
        await answerOf(
          await api.post('/api/songs', {
            data: { title, slides: [{ content: title, sortOrder: 0 }] },
          }),
        )
      }
      await show('E2E Osana')
      await expect.poll(() => titles()).toEqual(['E2E Osana'])
      const [today] = (await history()).items
      const uuidOf = (title: string) => {
        const db = new DatabaseSync(server.databasePath, { readOnly: true })
        try {
          const row = db
            .prepare('SELECT uuid FROM songs WHERE title = ?')
            .get(title) as { uuid: string }
          return row.uuid
        } finally {
          db.close()
        }
      }

      const folder = makeTempDir('songs-shown-restore')
      try {
        const [march, may] = [1772350000, 1777700000]
        const osana = uuidOf('E2E Osana')
        const source = join(folder, 'songs.sqlite')
        const db = new DatabaseSync(source)
        db.exec(
          'CREATE TABLE shown (source text, song_uuid text, title text, time integer, kind text)',
        )
        const add = db.prepare('INSERT INTO shown VALUES (?, ?, ?, ?, ?)')
        for (const row of [
          ['a.db', osana, 'E2E Osana', march, 'shown'],
          ['b.db', osana, 'E2E Osana', march, 'shown'],
          ['b.db', osana, 'E2E Osana', may, 'shown'],
          // From before songs had a uuid: the same showing, then a song only
          // its title tells (with the cedilla letters of then).
          ['old.db', null, 'E2E Osana', march, 'shown'],
          ['old.db', '', 'E2E Bucuraţi-vă', march + 600, 'shown'],
          // Two songs have the title, and none has it.
          ['old.db', null, 'E2E Twin', march, 'shown'],
          ['old.db', null, 'E2E Forgotten', march, 'shown'],
          // Deleted since, but its uuid is known.
          ['a.db', 'e2e-deleted', 'E2E Deleted', may + 60, 'shown'],
          // Never shown, and dates that can't be.
          ['a.db', osana, 'E2E Osana', may + 5000, 'sung'],
          ['a.db', osana, 'E2E Osana', 0, 'shown'],
          ['a.db', osana, 'E2E Osana', now() + DAY, 'shown'],
        ])
          add.run(...row)
        db.close()

        const restore = (...flags: string[]) =>
          execFileSync(
            'bun',
            [RESTORE, '--into', server.databasePath, ...flags, source],
            { cwd: folder, stdio: 'pipe', timeout: 120_000 },
          ).toString()

        expect(restore()).toContain('to add: 4')
        expect((await history()).items).toEqual([today])

        const said = restore('--apply')
        expect(said).toContain('added: 4')
        expect(said).toContain('LEFT OUT "E2E Twin"')
        expect(said).toContain('LEFT OUT "E2E Forgotten"')
        const { items } = await history()
        expect(
          items.map(({ title, shownAt }) => [title, shownAt / 1000]),
        ).toEqual([
          ['E2E Osana', today.shownAt / 1000],
          ['E2E Deleted', may + 60],
          ['E2E Osana', may],
          ['E2E Bucurați-vă', march + 600],
          ['E2E Osana', march],
        ])
        expect(items[0]).toEqual(today)

        expect(restore('--apply')).toContain('added: 0')
        expect((await history()).items).toEqual(items)
      } finally {
        removeTempDir(folder)
      }
      expect((await api.delete('/api/songs-shown')).ok()).toBe(true)
      await stopShowing()
    })

    test('who may not show on the screens reads it and never empties it', async ({
      playwright,
    }) => {
      await show('E2E Osana')
      await expect.poll(() => titles()).toEqual(['E2E Osana'])
      const users = await answerOf<{ id: number; name: string }[]>(
        await api.get('/api/auth/local-users'),
      )
      const viewer = await playwright.request.newContext({
        baseURL: server.baseURL,
        storageState: { cookies: [], origins: [] },
      })
      try {
        const login = await viewer.post('/api/auth/login', {
          data: { userId: users.find(({ name }) => name === 'Public')?.id },
        })
        expect(login.ok(), await login.text()).toBe(true)
        expect((await viewer.get('/api/songs-shown')).ok()).toBe(true)
        expect((await viewer.delete('/api/songs-shown')).status()).toBe(403)
      } finally {
        await viewer.dispose()
      }
      expect(await titles()).toEqual(['E2E Osana'])
    })
  })
