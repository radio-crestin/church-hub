import { DatabaseSync } from 'node:sqlite'
import { gunzipSync } from 'node:zlib'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * Computers of one church on different versions of the app (CH-477,
 * docs/sync-format.md): what a newer version adds to the church's data is
 * never lost by an edit made here, what an older one left out isn't emptied
 * here, an updated app reads what the version before it skipped, and one too
 * old to sync keeps its edits until it is updated. The other computer is
 * this spec, writing to the sync service with a device's own token.
 */

type Fields = Record<string, unknown>
interface Row extends Fields {
  uuid: string
  title: string
  slides: Fields[]
  items: Fields[]
}
interface Change {
  type: string
  version: number
  data: Row
}

const s3 = new FakeS3()
const service = new SyncService()
const computer = new ExtraServer()

let api: APIRequestContext
let church: { churchId: string; readUrl: string }
let token = ''

const readJson = async <T>(path: string): Promise<T> => {
  const response = await fetch(`${church.readUrl}/${path}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  return JSON.parse(
    (path.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8'),
  )
}

/** The row as the church has it now. */
async function inChurch(uuid: string): Promise<Change> {
  const { segments } = await readJson<{ segments: { key: string }[] }>(
    'head.json',
  )
  let found: Change | undefined
  for (const { key } of segments) {
    const { changes } = await readJson<{
      changes: (Change & { uuid: string })[]
    }>(key)
    found = changes.find((change) => change.uuid === uuid) ?? found
  }
  if (!found) throw new Error(`${uuid} is not in the church's data`)
  return found
}

/** Another device writes a row: `edit` on what the church has of it. */
async function elsewhere(
  type: string,
  uuid: string,
  edit: (row: Row) => Fields,
  version?: number,
  updatedAt: unknown = Math.floor(Date.now() / 1000) + 2,
) {
  const now = version === 0 ? null : await inChurch(uuid)
  const response = await fetch(
    `${service.url}/sync/churches/${church.churchId}/changes`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        format: 99,
        changes: [
          {
            type,
            uuid,
            op: 'upsert',
            baseVersion: now?.version ?? 0,
            data: {
              ...edit(now?.data ?? ({} as Row)),
              uuid,
              updatedAt,
            },
          },
        ],
      }),
    },
  )
  expect(response.status, await response.text()).toBe(200)
}

const syncNow = async () =>
  (await api.post('/api/sync/now')).json() as Promise<{
    error?: string
    data?: { skipped?: string }
  }>

const pendingCount = async () =>
  (await (await api.get('/api/sync/status')).json()).data.pendingCount as number

/** Until nothing waits here and what the church had was read. */
async function synced() {
  await expect
    .poll(async () => (await syncNow()).error ?? (await pendingCount()), {
      timeout: 60_000,
    })
    .toBe(0)
}

const verse = (text: string, sortOrder: number) => ({
  content: `<p>${text}</p>`,
  sortOrder,
})

async function newSong(title: string, verses: string[]) {
  const saved = await api.post('/api/songs', {
    data: { title, slides: verses.map(verse) },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
  const { id } = (await saved.json()).data as { id: number }
  return { id, uuid: uuidOf('songs', id) }
}

async function newProgram(title: string, slides: string[]) {
  const saved = await api.post('/api/schedules', { data: { title } })
  const { id } = (await saved.json()).data as { id: number }
  for (const slideContent of slides) {
    const added = await api.post(`/api/schedules/${id}/items`, {
      data: { slideType: 'announcement', slideContent },
    })
    expect(added.ok(), await added.text()).toBe(true)
  }
  return { id, uuid: uuidOf('schedules', id) }
}

async function rename(
  path: '/api/songs' | '/api/schedules',
  id: number,
  title: string,
) {
  const renamed = await api.post(path, { data: { id, title } })
  expect(renamed.ok(), await renamed.text()).toBe(true)
}

function inDatabase<T>(work: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(computer.databasePath)
  db.exec('PRAGMA busy_timeout = 8000')
  try {
    return work(db)
  } finally {
    db.close()
  }
}

const uuidOf = (table: string, id: number) =>
  inDatabase(
    (db) =>
      db.prepare(`SELECT uuid FROM ${table} WHERE id = ?`).get(id) as {
        uuid: string
      },
  ).uuid

const setting = (key: string) =>
  inDatabase(
    (db) =>
      db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
        | { value: string }
        | undefined,
  )?.value

/** How many files of the church's data its devices have read so far. */
const filesRead = () =>
  s3.reads.filter(({ path }) => path.endsWith('.json.gz')).length

/**
 * As the first start after an update from a version before v0.1.129 leaves
 * it: what that one had read of the church (note-names-known-before), which
 * is neither a row's kept versions nor every setting, nor `also`.
 */
const updatedFromOlder = (also = '') =>
  inDatabase((db) =>
    db
      .prepare(
        `UPDATE sync_known_names SET names = (
           SELECT json_group_array(value) FROM json_each(names)
            WHERE value NOT LIKE 'setting:%' AND value NOT LIKE '%.otherVersions'
              AND value != ?)`,
      )
      .run(also),
  )

/**
 * As the computer stood before its first start on this version (stopped):
 * no list of what it had read, on data an older version synced first: the
 * tables made since stand after the sync's own.
 */
const beforeItsUpdate = (madeSince: readonly string[]) =>
  inDatabase((db) => {
    db.exec('DROP TABLE sync_known_names')
    for (const name of madeSince) {
      const [table, ...indexes] = db
        .prepare(
          `SELECT sql FROM sqlite_master WHERE tbl_name = ? AND sql IS NOT NULL
            ORDER BY type = 'index'`,
        )
        .all(name) as { sql: string }[]
      db.exec(`ALTER TABLE ${name} RENAME TO made_before`)
      db.exec(table.sql)
      db.exec(`INSERT INTO ${name} SELECT * FROM made_before`)
      db.exec('DROP TABLE made_before')
      for (const { sql } of indexes) db.exec(sql)
    }
  })

async function startComputer() {
  await computer.start()
  api = await computer.adminRequest()
}

test.describe
  .serial('Computers of a church on different versions', () => {
    test.setTimeout(180_000)

    test.beforeAll(async () => {
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      await startComputer()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status(), await connected.text()).toBe(200)
      church = (await connected.json()).data
      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const device = await api.post('/api/sync/cloud/devices', {
        data: {
          userId: users.find(({ isSuperAdmin }) => isSuperAdmin)?.id,
          name: 'Newer computer',
        },
      })
      token = (await device.json()).data.token
      await synced()
    })

    test.afterAll(async () => {
      await api?.dispose()
      await computer.dispose()
      await service.dispose()
      await s3.stop()
    })

    test('an edit here keeps what a newer version added to a song, its verses, a program and its items', async () => {
      const song = await newSong('Newer song', ['one', 'two', 'three'])
      const program = await newProgram('Newer program', ['welcome', 'goodbye'])
      await synced()

      await elsewhere('song', song.uuid, (row) => ({
        ...row,
        mood: { name: 'joyful', since: [1, 2] },
        slides: row.slides.map((slide, at) => ({ ...slide, colour: `c${at}` })),
      }))
      await elsewhere('schedule', program.uuid, (row) => ({
        ...row,
        venue: 'Main hall',
        playback: { ...(row.playback as Fields), fadeSeconds: 3 },
        items: row.items.map((item, at) => ({ ...item, light: `l${at}` })),
      }))
      await synced()
      // Read here, and nothing of it sent back by itself.
      expect((await inChurch(song.uuid)).data.mood).toEqual({
        name: 'joyful',
        since: [1, 2],
      })

      // Here: a new title, a verse changed, the last one moved first.
      const edited = await api.post('/api/songs', {
        data: {
          id: song.id,
          title: 'Newer song, edited here',
          slides: ['three', 'one', 'two, changed'].map(verse),
        },
      })
      expect(edited.ok(), await edited.text()).toBe(true)
      await rename('/api/schedules', program.id, 'Newer program, edited here')
      await synced()

      const songNow = (await inChurch(song.uuid)).data
      expect(songNow.title).toBe('Newer song, edited here')
      expect(songNow.mood).toEqual({ name: 'joyful', since: [1, 2] })
      expect(
        songNow.slides.map(({ content, colour }) => [content, colour]),
      ).toEqual([
        ['<p>three</p>', 'c2'],
        ['<p>one</p>', 'c0'],
        ['<p>two, changed</p>', 'c1'],
      ])
      const programNow = (await inChurch(program.uuid)).data
      expect(programNow.title).toBe('Newer program, edited here')
      expect(programNow.venue).toBe('Main hall')
      expect(programNow.playback).toMatchObject({ fadeSeconds: 3 })
      expect(programNow.items.map(({ light }) => light)).toEqual(['l0', 'l1'])
    })

    test('what an older version leaves out of its edit stays here, and goes back with the next edit', async () => {
      const song = await newSong('Older song', ['one'])
      const program = await newProgram('Older program', ['welcome', 'timer'])
      inDatabase((db) => {
        db.prepare(
          `UPDATE songs SET alternate_titles = '["Other name"]' WHERE id = ?`,
        ).run(song.id)
        db.prepare(
          `UPDATE schedule_items SET item_config = '{"minutes":5}', advance_seconds = 30
            WHERE schedule_id = ? AND slide_content = 'timer'`,
        ).run(program.id)
      })
      await synced()
      const names = (await inChurch(song.uuid)).data.alternateTitles
      expect(names).toBe('["Other name"]')

      await elsewhere('song', song.uuid, ({ alternateTitles: _, ...row }) => ({
        ...row,
        title: 'Older song, edited there',
      }))
      await elsewhere('schedule', program.uuid, (row) => ({
        ...row,
        items: row.items
          .map(
            ({ itemConfig: _c, advanceSeconds: _s, isSung: _i, ...item }) => ({
              ...item,
            }),
          )
          .reverse()
          .map((item, sortOrder) => ({ ...item, sortOrder })),
      }))
      await synced()
      const items = () =>
        inDatabase((db) =>
          db
            .prepare(
              `SELECT slide_content AS content, item_config AS config, advance_seconds AS seconds
                 FROM schedule_items WHERE schedule_id = ? ORDER BY sort_order`,
            )
            .all(program.id),
        ).map((item) => ({ ...item }))
      expect(items()).toEqual([
        { content: 'timer', config: '{"minutes":5}', seconds: 30 },
        { content: 'welcome', config: null, seconds: null },
      ])

      await rename('/api/songs', song.id, 'Older song, edited here')
      await rename('/api/schedules', program.id, 'Older program, edited here')
      await synced()
      expect((await inChurch(song.uuid)).data).toMatchObject({
        title: 'Older song, edited here',
        alternateTitles: names,
      })
      expect((await inChurch(program.uuid)).data.items).toMatchObject([
        { itemConfig: '{"minutes":5}', advanceSeconds: 30 },
        { itemConfig: null, advanceSeconds: null },
      ])
    })

    test('what an older version left out is back in the church’s data without an edit here, for who joins after', async () => {
      const song = await newSong('Song edited by an older one', ['one'])
      const program = await newProgram('Program edited by an older one', [
        'timer',
      ])
      inDatabase((db) => {
        db.prepare(
          `UPDATE songs SET alternate_titles = '["Other name"]' WHERE id = ?`,
        ).run(song.id)
        db.prepare(
          `UPDATE schedule_items SET item_config = '{"minutes":5}' WHERE schedule_id = ?`,
        ).run(program.id)
      })
      await synced()
      await elsewhere('song', song.uuid, ({ alternateTitles: _, ...row }) => ({
        ...row,
        title: 'Song edited there',
      }))
      await elsewhere('schedule', program.uuid, (row) => ({
        ...row,
        title: 'Program edited there',
        items: row.items.map(({ itemConfig: _, ...item }) => item),
      }))
      await synced()

      // A computer that joins now reads this, and its next edit sends it on.
      await expect
        .poll(async () => {
          await syncNow()
          return (await inChurch(song.uuid)).data
        })
        .toMatchObject({
          title: 'Song edited there',
          alternateTitles: '["Other name"]',
        })
      await expect
        .poll(async () => {
          await syncNow()
          return (await inChurch(program.uuid)).data
        })
        .toMatchObject({
          title: 'Program edited there',
          items: [{ itemConfig: '{"minutes":5}' }],
        })
    })

    test('an updated app reads once what the version before it skipped, and the edits that waited remove none of it', async () => {
      const song = await newSong('Skipped song', ['one'])
      const edited = await newSong('Skipped song, edited', ['one'])
      const kept = [
        {
          id: 'kept-1',
          device: 'Another computer',
          savedAt: 1,
          shown: { device: 'A phone', savedAt: 2 },
          fields: { title: 'The other title' },
        },
      ]
      await synced()
      for (const { uuid } of [song, edited]) {
        await elsewhere('song', uuid, (row) => ({
          ...row,
          alternateTitles: '["Other name"]',
          otherVersions: kept,
        }))
      }
      await elsewhere(
        'setting',
        'song_sources_off',
        () => ({ value: '["a"]' }),
        0,
      )
      await synced()
      await computer.stop()
      updatedFromOlder()
      inDatabase((db) => {
        db.exec(`UPDATE sync_state SET applying = 1`)
        db.exec(`DELETE FROM app_settings WHERE key = 'song_sources_off'`)
        db.exec('DELETE FROM sync_other_versions')
        db.exec(`UPDATE sync_state SET applying = 0`)
        db.prepare(
          `UPDATE songs SET title = 'Edited on the older version', updated_at = unixepoch() + 5
            WHERE id = ?`,
        ).run(edited.id)
        // That version's own record of the row has no field it doesn't know.
        db.exec(
          `UPDATE sync_edit_bases SET data = json_remove(data, '$.otherVersions')`,
        )
      })

      await startComputer()
      const before = filesRead()
      await synced()
      expect(filesRead() - before).toBeGreaterThan(3)
      expect(setting('song_sources_off')).toBe('["a"]')
      for (const { id, uuid } of [song, edited]) {
        const { data } = await (await api.get(`/api/songs/${id}`)).json()
        expect(data.otherVersions).toMatchObject([{ id: 'kept-1' }])
        expect((await inChurch(uuid)).data).toMatchObject({
          alternateTitles: '["Other name"]',
          otherVersions: kept,
        })
      }
      expect((await inChurch(edited.uuid)).data.title).toBe(
        'Edited on the older version',
      )

      // Once: neither the next sync nor the next start reads it all again.
      await computer.stop()
      await startComputer()
      const afterOnce = filesRead()
      await synced()
      expect(filesRead()).toBe(afterOnce)
    })

    test('what an older version once skipped is taken from the church’s same edit, and what this one holds stays', async () => {
      const song = await newSong('Song read by halves', ['one'])
      const program = await newProgram('Program read by halves', ['welcome'])
      const made = await api.post('/api/users', {
        data: {
          name: 'Half read',
          email: 'half@example.com',
          permissions: ['songs.view'],
        },
      })
      const { id: userId } = (await made.json()).data.user as { id: number }
      inDatabase((db) => {
        db.prepare(
          `UPDATE songs SET alternate_titles = '["Other name"]' WHERE id = ?`,
        ).run(song.id)
        db.prepare('UPDATE schedules SET loop = 1 WHERE id = ?').run(program.id)
      })
      await synced()

      // As a version that knows these fields leaves them, on data an older
      // one read without them: the same edits, with nothing there.
      await computer.stop()
      updatedFromOlder()
      inDatabase((db) => {
        db.exec('UPDATE sync_state SET applying = 1')
        db.prepare('UPDATE songs SET alternate_titles = NULL WHERE id = ?').run(
          song.id,
        )
        db.prepare(
          'UPDATE schedules SET loop = 0, autoplay_by_text = 0 WHERE id = ?',
        ).run(program.id)
        db.prepare('UPDATE users SET email = NULL WHERE id = ?').run(userId)
        db.exec('UPDATE sync_state SET applying = 0')
      })
      await startComputer()
      await synced()
      await rename('/api/songs', song.id, 'Song read whole')
      await rename('/api/schedules', program.id, 'Program read whole')
      const renamed = await api.put(`/api/users/${userId}`, {
        data: { name: 'Whole' },
      })
      expect(renamed.ok(), await renamed.text()).toBe(true)
      await synced()

      expect((await inChurch(song.uuid)).data).toMatchObject({
        title: 'Song read whole',
        alternateTitles: '["Other name"]',
      })
      expect((await inChurch(program.uuid)).data).toMatchObject({
        title: 'Program read whole',
        // 0 is what someone chose here: a new program has 1.
        playback: { loop: 1, autoplayByText: 0 },
      })
      expect((await inChurch(uuidOf('users', userId))).data).toMatchObject({
        name: 'Whole',
        email: 'half@example.com',
      })
    })

    // In this order: this computer's data gets older from one to the next.
    for (const { title, madeSince, after } of [
      {
        title: 'clears what v0.1.127 had read here',
        madeSince: [],
        after: { alternateTitles: null, otherVersions: [] },
      },
      {
        title: 'keeps the versions v0.1.118 had skipped here',
        madeSince: ['song_music_links'],
        after: { alternateTitles: null, otherVersions: [{ id: 'kept-1' }] },
      },
      {
        title: 'removes nothing v0.1.102 had skipped here',
        madeSince: ['seeded_defaults', 'song_music_links'],
        after: {
          alternateTitles: '["Other name"]',
          otherVersions: [{ id: 'kept-1' }],
        },
      },
    ] as const) {
      test(`an edit that waited ${title}, without a record of the row before it`, async () => {
        const song = await newSong('Edited while refused', ['one'])
        const program = await newProgram('Noted while refused', ['timer'])
        await synced()
        await elsewhere('schedule', program.uuid, (row) => ({
          ...row,
          items: row.items.map((item) => ({ ...item, note: 'Ana reads' })),
        }))
        await elsewhere('song', song.uuid, (row) => ({
          ...row,
          alternateTitles: '["Other name"]',
          otherVersions: [
            {
              id: 'kept-1',
              device: 'Another computer',
              savedAt: 1,
              shown: { device: 'A phone', savedAt: 2 },
              fields: { title: 'The other title' },
            },
          ],
        }))
        await synced()
        await computer.stop()
        beforeItsUpdate(madeSince)
        inDatabase((db) => {
          db.prepare(
            `UPDATE songs SET title = 'Edited, then updated', alternate_titles = NULL,
                    updated_at = unixepoch() + 5 WHERE id = ?`,
          ).run(song.id)
          // None of these versions knew a note.
          db.prepare(
            'UPDATE schedule_items SET note = NULL WHERE schedule_id = ?',
          ).run(program.id)
          db.prepare(
            `UPDATE schedules SET title = 'Program edited, then updated',
                    updated_at = unixepoch() + 5 WHERE id = ?`,
          ).run(program.id)
          db.exec('DELETE FROM sync_other_versions')
          // With Google Drive none is kept.
          db.exec('DELETE FROM sync_edit_bases')
        })
        await startComputer()
        await synced()
        expect((await inChurch(song.uuid)).data).toMatchObject({
          title: 'Edited, then updated',
          ...after,
        })
        expect((await inChurch(program.uuid)).data).toMatchObject({
          title: 'Program edited, then updated',
          items: [{ note: 'Ana reads' }],
        })
      })
    }

    test('what was cleared on the version before the update, and still waited, stays cleared', async () => {
      const saved = await api.post('/api/songs', {
        data: {
          title: 'Cleared song',
          alternateTitles: ['Other name'],
          slides: [verse('one', 0)],
        },
      })
      const { id } = (await saved.json()).data as { id: number }
      const song = uuidOf('songs', id)
      const program = await newProgram('Cleared program', ['timer'])
      const member = await api.post('/api/users', {
        data: {
          name: 'Signed in',
          email: 'left@example.com',
          permissions: ['songs.view'],
        },
      })
      const { id: memberId } = (await member.json()).data.user
      const account = uuidOf('users', memberId)
      inDatabase((db) => {
        db.prepare(
          'UPDATE schedules SET loop = 1, autoplay_seconds = 12 WHERE id = ?',
        ).run(program.id)
        db.prepare(
          'UPDATE schedule_items SET advance_seconds = 30 WHERE schedule_id = ?',
        ).run(program.id)
      })
      await synced()
      await elsewhere('song', song, (row) => ({
        ...row,
        otherVersions: [
          {
            id: 'let-go',
            device: 'A phone',
            savedAt: 1,
            shown: { device: 'A computer', savedAt: 2 },
            fields: { title: 'Its other title' },
          },
        ],
      }))
      await synced()
      expect((await inChurch(song)).data.alternateTitles).toBe('["Other name"]')

      // v0.1.127 knows these fields: an edit there that empties them is one.
      await computer.stop()
      updatedFromOlder()
      inDatabase((db) => {
        db.prepare(
          `UPDATE songs SET alternate_titles = NULL, updated_at = unixepoch() + 5
            WHERE id = ?`,
        ).run(id)
        // Its kept version was let go there too, after the row was marked.
        db.exec(
          "DELETE FROM sync_other_versions WHERE versions LIKE '%let-go%'",
        )
        db.prepare(
          `UPDATE schedules SET loop = 0, autoplay_seconds = NULL, updated_at = unixepoch() + 5
            WHERE id = ?`,
        ).run(program.id)
        db.prepare(
          'UPDATE schedule_items SET advance_seconds = NULL WHERE schedule_id = ?',
        ).run(program.id)
        db.prepare(
          `UPDATE users SET email = NULL, name = 'Signed out', updated_at = unixepoch() + 5
            WHERE id = ?`,
        ).run(memberId)
      })
      await startComputer()
      await synced()

      expect((await inChurch(account)).data).toMatchObject({
        name: 'Signed out',
        email: '',
      })

      expect((await inChurch(song)).data).toMatchObject({
        alternateTitles: null,
        otherVersions: [],
      })
      expect((await inChurch(program.uuid)).data).toMatchObject({
        playback: { loop: 0, autoplaySeconds: null },
        items: [{ advanceSeconds: null }],
      })
    })

    test('an edit here doesn’t say that what an older version left out is empty: another computer may hold it', async () => {
      const song = await newSong('Left out song', ['one'])
      const program = await newProgram('Left out program', ['timer'])
      await synced()
      await elsewhere('song', song.uuid, ({ otherVersions: _, ...row }) => row)
      await elsewhere('schedule', program.uuid, (row) => ({
        ...row,
        items: row.items.map(({ advanceSeconds: _, ...item }) => item),
      }))
      await synced()
      await rename('/api/songs', song.id, 'Left out song, edited here')
      await rename('/api/schedules', program.id, 'Left out program, edited')
      await synced()

      const { data: songNow } = await inChurch(song.uuid)
      expect(songNow.title).toBe('Left out song, edited here')
      expect(songNow).not.toHaveProperty('otherVersions')
      const { data: programNow } = await inChurch(program.uuid)
      expect(programNow.title).toBe('Left out program, edited')
      expect(programNow.items[0]).toMatchObject({ slideContent: 'timer' })
      expect(programNow.items[0]).not.toHaveProperty('advanceSeconds')
    })

    test('during a service it doesn’t read the church again and holds the edits that need it, saying so; an account switched off goes out at once', async () => {
      const song = await newSong('Shown song', ['one'])
      const member = await api.post('/api/users', {
        data: { name: 'Member', permissions: ['songs.view'] },
      })
      expect(member.ok(), await member.text()).toBe(true)
      const { id: memberId } = (await member.json()).data.user
      await synced()
      const shown = await api.post('/api/presentation/temporary-song', {
        data: { songId: song.id },
      })
      expect(shown.ok(), await shown.text()).toBe(true)
      // Shown before it finds what it skipped: no sync can come between. An
      // account waits for nothing, even with something of it still to read.
      updatedFromOlder('user.email')
      await rename('/api/songs', song.id, 'Shown song, edited in the service')
      const before = filesRead()
      const off = await api.put(`/api/users/${memberId}`, {
        data: { isActive: false },
      })
      expect(off.ok(), await off.text()).toBe(true)
      expect(await syncNow()).toMatchObject({
        data: { success: true, skipped: 'after_service' },
      })
      expect(filesRead()).toBe(before)
      expect(await pendingCount()).toBe(1)
      expect((await inChurch(song.uuid)).data.title).toBe('Shown song')
      expect((await inChurch(uuidOf('users', memberId))).data.isActive).toBe(0)
      const held = async () =>
        (await (await api.get('/api/backend/status')).json()).data.sync
          .waitsForService as boolean
      expect(await held()).toBe(true)

      expect((await api.post('/api/presentation/stop')).ok()).toBe(true)
      await synced()
      expect(filesRead()).toBeGreaterThan(before)
      expect(await held()).toBe(false)
      expect((await inChurch(song.uuid)).data.title).toBe(
        'Shown song, edited in the service',
      )
    })

    test('a version too old to sync keeps its edits and says so; they go out once it is taken again', async () => {
      const song = await newSong('Waiting song', ['one'])
      await synced()
      await service.dispose()
      await service.start(s3.endpoint, {
        SYNC_COMPACT_AFTER: '100000',
        SYNC_LOWEST_FORMAT: '3',
      })
      await rename('/api/songs', song.id, 'Waiting song, edited')
      for (let i = 0; i < 2; i++) {
        expect((await syncNow()).error).toBe('update_required')
      }
      const { sync } = (await (await api.get('/api/backend/status')).json())
        .data as { sync: Fields }
      expect(sync).toMatchObject({
        updateRequired: true,
        unreachableSince: null,
        pendingCount: 1,
      })
      // Nothing else stops, and the edit is still here.
      const { data } = await (await api.get(`/api/songs/${song.id}`)).json()
      expect(data.title).toBe('Waiting song, edited')
      expect((await inChurch(song.uuid)).data.title).toBe('Waiting song')

      await service.dispose()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      await synced()
      expect((await inChurch(song.uuid)).data.title).toBe(
        'Waiting song, edited',
      )
      expect(
        (await (await api.get('/api/backend/status')).json()).data.sync
          .updateRequired,
      ).toBe(false)
    })

    test('a church in a format newer than this version reads is left alone', async () => {
      const song = await newSong('Future song', ['one'])
      await synced()
      const key = [...s3.objects.keys()].find((path) =>
        path.endsWith(`${new URL(church.readUrl).pathname}/head.json`),
      )
      const head = s3.objects.get(key ?? '')
      expect(head, 'the church’s head.json').toBeTruthy()
      await rename('/api/songs', song.id, 'Future song, edited')
      s3.objects.set(
        key as string,
        Buffer.from(
          JSON.stringify({
            ...JSON.parse(String(head)),
            schemaVersion: 99,
            seq: JSON.parse(String(head)).seq + 1,
          }),
        ),
      )
      const before = filesRead()
      expect((await syncNow()).error).toBe('update_required')
      expect(filesRead()).toBe(before)
      expect(await pendingCount()).toBe(1)

      s3.objects.set(key as string, head as Buffer)
      await synced()
      expect((await inChurch(song.uuid)).data.title).toBe('Future song, edited')
    })

    test('an account’s email removed on another computer is gone here, and an edit here doesn’t bring it back', async () => {
      const made = await api.post('/api/users', {
        data: {
          name: 'Signs in',
          email: 'member@example.com',
          permissions: ['songs.view'],
        },
      })
      expect(made.ok(), await made.text()).toBe(true)
      const { id } = (await made.json()).data.user as { id: number }
      const uuid = uuidOf('users', id)
      await synced()
      expect((await inChurch(uuid)).data.email).toBe('member@example.com')

      await elsewhere('user', uuid, (row) => ({ ...row, email: '' }))
      await synced()
      const renamed = await api.put(`/api/users/${id}`, {
        data: { name: 'Signed in' },
      })
      expect(renamed.ok(), await renamed.text()).toBe(true)
      await synced()
      expect((await inChurch(uuid)).data).toMatchObject({
        name: 'Signed in',
        email: '',
      })

      // v0.1.127 took that edit but kept the email: gone with the update.
      await computer.stop()
      updatedFromOlder()
      inDatabase((db) => {
        db.exec('UPDATE sync_state SET applying = 1')
        db.prepare(
          "UPDATE users SET email = 'member@example.com' WHERE id = ?",
        ).run(id)
        db.exec('UPDATE sync_state SET applying = 0')
      })
      await startComputer()
      await synced()
      const again = await api.put(`/api/users/${id}`, {
        data: { name: 'Signed in on the new version' },
      })
      expect(again.ok(), await again.text()).toBe(true)
      await synced()
      expect((await inChurch(uuid)).data).toMatchObject({
        name: 'Signed in on the new version',
        email: '',
      })
    })

    test('a row whose title is no text, or whose date is none, stops nothing', async () => {
      const song = await newSong('Marked song', ['one'])
      await synced()
      await elsewhere(
        'song_bookmark',
        'e2e-odd-bookmark',
        () => ({
          songUuid: song.uuid,
          songTitle: [{ toString: 1 }],
          sortOrder: 0,
          isSung: 0,
          sungAt: null,
          createdAt: 1,
        }),
        0,
        [{ toString: 1 }],
      )
      await rename('/api/songs', song.id, 'Marked song, edited')
      await synced()
      expect((await inChurch(song.uuid)).data.title).toBe('Marked song, edited')
    })
  })
