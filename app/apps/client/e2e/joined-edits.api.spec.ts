import { gunzipSync } from 'node:zlib'
import { removeHtmlTags } from '@church-hub/song-formats'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { GatedProxy } from './helpers/gated-proxy'
import { SyncService } from './helpers/sync-service'

/**
 * A song or program changed on the church computer and on a phone before
 * either saw the other's change (CH-403, service/sync/join-edits): the
 * changes of both are kept, nothing twice, and where both changed the same
 * part the newest shows and the other is one tap away. This server is the
 * computer, its way to the service cut meanwhile; the phone writes to the
 * service with its own token.
 */

interface Row {
  uuid: string
  title: string
  updatedAt: number
  slides?: Record<string, unknown>[]
  items?: Record<string, unknown>[]
  otherVersions?: unknown[]
}
interface Change {
  type: string
  uuid: string
  op: 'upsert' | 'delete'
  version: number
  data?: Row
}

const s3 = new FakeS3()
const service = new SyncService()
const computersWay = new GatedProxy(service.url)
const stamp = Date.now()

let churchId = ''
let readUrl = ''
let token = ''

/** Every row of the church as last published, by uuid. */
async function allPublished(): Promise<Map<string, Change>> {
  const head = await (await fetch(`${readUrl}/head.json`)).json()
  const latest = new Map<string, Change>()
  for (const { key } of head.segments as { key: string }[]) {
    const segment = await fetch(`${readUrl}/${key}`)
    const bytes = Buffer.from(await segment.arrayBuffer())
    const { changes } = JSON.parse(gunzipSync(bytes).toString('utf8')) as {
      changes: Change[]
    }
    for (const change of changes) latest.set(change.uuid, change)
  }
  return latest
}

const published = async (uuid: string) => (await allPublished()).get(uuid)

async function synced(computer: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await computer.post('/api/sync/now')
        const status = await (await computer.get('/api/sync/status')).json()
        return status.data.pendingCount
      },
      { timeout: 30_000, intervals: [300, 500, 1000] },
    )
    .toBe(0)
}

type Edit = ((row: Row) => Partial<Row>) | 'delete'

/** The phone changes the church's rows: `edit` on what it last had. */
async function phoneChanges(
  type: 'song' | 'schedule',
  before: Change | Change[],
  edit: Edit,
  at = Math.floor(Date.now() / 1000) + 60,
) {
  const response = await fetch(
    `${service.url}/sync/churches/${churchId}/changes`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        changes: [before].flat().map(({ uuid, version, data }) => ({
          type,
          uuid,
          baseVersion: version,
          ...(edit === 'delete'
            ? { op: 'delete', deletedAt: at }
            : {
                op: 'upsert',
                data: {
                  ...data,
                  ...edit(data as Row),
                  updatedAt: at,
                  modifiedByDevice: 'E2E phone',
                },
              }),
        })),
      }),
    },
  )
  expect(response.status, await response.text()).toBe(200)
}

/** `onPhone` and `onComputer` happen before either hears of the other. */
async function atTheSameTime(
  computer: APIRequestContext,
  onComputer: () => Promise<unknown>,
  onPhone: () => Promise<unknown>,
) {
  computersWay.isOpen = false
  await onComputer()
  await onPhone()
  computersWay.isOpen = true
  await synced(computer)
}

const slide = (text: string, sortOrder: number) => ({
  content: `<p>${text}</p>`,
  sortOrder,
})

async function saveSong(
  computer: APIRequestContext,
  song: { id?: number; title: string; verses: string[] },
) {
  const { verses, ...rest } = song
  const saved = await computer.post('/api/songs', {
    data: { ...rest, slides: verses.map(slide) },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
  return (await saved.json()).data as { id: number; uuid: string }
}

const versesOf = (slides: { content: string }[]) =>
  slides.map(({ content }) => removeHtmlTags(content))

async function songOnComputer(computer: APIRequestContext, id: number) {
  const { data } = await (await computer.get(`/api/songs/${id}`)).json()
  return {
    title: data.title as string,
    verses: versesOf(data.slides),
    otherVersions: data.otherVersions as
      | { id: string; device: string | null }[]
      | undefined,
  }
}

test.describe
  .serial('A song or program changed on two devices at once', () => {
    test.setTimeout(120_000)

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      await computersWay.start()
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: computersWay.url },
      })
      expect(connected.status(), await connected.text()).toBe(200)
      ;({ churchId, readUrl } = (await connected.json()).data)
      const user = await request.post('/api/users', {
        data: {
          name: `E2E Phone Editor ${stamp}`,
          permissions: [
            'songs.view',
            'songs.edit',
            'songs.delete',
            'programs.view',
            'programs.edit',
          ],
        },
      })
      const device = await request.post('/api/sync/cloud/devices', {
        data: {
          userId: (await user.json()).data.user.id,
          name: 'E2E phone',
        },
      })
      token = (await device.json()).data.token
      await synced(request)
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await computersWay.stop()
      await service.dispose()
      await s3.stop()
    })

    test('different parts of a song: both are there, on every device', async ({
      request,
    }) => {
      const title = `E2E Joined ${stamp}`
      const verses = ['one', 'two', 'three']
      const { id, uuid } = await saveSong(request, { title, verses })
      await synced(request)
      const before = (await published(uuid)) as Change

      await atTheSameTime(
        request,
        () =>
          saveSong(request, {
            id,
            title,
            verses: ['one, by the computer', 'two', 'three', 'four'],
          }),
        () =>
          phoneChanges('song', before, ({ slides = [] }) => ({
            title: `${title}, by the phone`,
            slides: [
              slides[0],
              { ...slides[1], ...slide('between', 1) },
              { ...slides[1], sortOrder: 2 },
              { ...slides[2], ...slide('three, by the phone', 3) },
            ],
          })),
      )

      const joined = {
        title: `${title}, by the phone`,
        verses: [
          'one, by the computer',
          'between',
          'two',
          'three, by the phone',
          'four',
        ],
      }
      const here = await songOnComputer(request, id)
      expect(here).toEqual({ ...joined, otherVersions: undefined })
      const church = (await published(uuid))?.data as Row
      expect({
        title: church.title,
        verses: versesOf(church.slides as { content: string }[]),
      }).toEqual(joined)
      expect(church.otherVersions).toEqual([])
      // Newer than either, so the phone takes it.
      expect(church.updatedAt).toBeGreaterThan(Date.now() / 1000 + 30)
    })

    test('the same verse: the newest shows, the other is one tap away, and back', async ({
      request,
    }) => {
      const title = `E2E Two Versions ${stamp}`
      const { id, uuid } = await saveSong(request, {
        title,
        verses: ['one', 'two'],
      })
      await synced(request)
      const before = (await published(uuid)) as Change

      await atTheSameTime(
        request,
        () =>
          saveSong(request, {
            id,
            title,
            verses: ['one, by the computer', 'two'],
          }),
        () =>
          phoneChanges('song', before, ({ slides = [] }) => ({
            title: `${title}, by the phone`,
            slides: [
              { ...slides[0], ...slide('one, by the phone', 0) },
              slides[1],
            ],
          })),
      )

      const newest = {
        title: `${title}, by the phone`,
        verses: ['one, by the phone', 'two'],
      }
      const joined = await songOnComputer(request, id)
      expect(joined).toMatchObject(newest)
      expect(joined.otherVersions).toHaveLength(1)
      const [other] = joined.otherVersions ?? []
      expect(other).toMatchObject({ shown: { device: 'E2E phone' } })
      expect(((await published(uuid))?.data as Row).otherVersions).toHaveLength(
        1,
      )

      const choose = `/api/songs/${id}/other-versions/${other.id}`
      await test.step('one tap shows it, with what only the phone changed', async () => {
        expect((await request.post(choose)).status()).toBe(200)
        expect(await songOnComputer(request, id)).toMatchObject({
          title: `${title}, by the phone`,
          verses: ['one, by the computer', 'two'],
          otherVersions: [{ id: other.id, device: 'E2E phone' }],
        })
        await synced(request)
        const church = (await published(uuid))?.data as Row
        expect(versesOf(church.slides as { content: string }[])).toEqual([
          'one, by the computer',
          'two',
        ])
      })
      await test.step('the same tap goes back', async () => {
        expect((await request.post(choose)).status()).toBe(200)
        expect(await songOnComputer(request, id)).toMatchObject(newest)
      })
      await test.step('keeping one lets the other go, for everyone', async () => {
        expect((await request.delete(choose)).status()).toBe(200)
        const kept = await songOnComputer(request, id)
        expect(kept).toEqual({ ...newest, otherVersions: undefined })
        await synced(request)
        expect(((await published(uuid))?.data as Row).otherVersions).toEqual([])
        expect((await request.post(choose)).status()).toBe(404)
      })
    })

    test('a program: what each side added is there once, what one removed is gone', async ({
      request,
    }) => {
      const songs = await Promise.all(
        ['a', 'b', 'both', 'computer', 'phone'].map((name) =>
          saveSong(request, {
            title: `E2E Program ${name} ${stamp}`,
            verses: [name],
          }),
        ),
      )
      const [a, b, both, computer, phone] = songs
      const program = await request.post('/api/schedules', {
        data: { title: `E2E Joined Program ${stamp}` },
      })
      const { id, uuid } = (await program.json()).data
      const add = async (songId: number) => {
        const added = await request.post(`/api/schedules/${id}/items`, {
          data: { songId },
        })
        expect(added.ok(), await added.text()).toBe(true)
        return (await added.json()).data.id as number
      }
      await add(a.id)
      await add(b.id)
      await synced(request)
      const before = (await published(uuid)) as Change

      await atTheSameTime(
        request,
        async () => {
          await add(computer.id)
          await add(both.id)
        },
        () =>
          phoneChanges('schedule', before, ({ items = [] }) => {
            const song = (songUuid: string, sortOrder: number) => ({
              ...items[0],
              songUuid,
              sortOrder,
            })
            // It took `a` out, and added two of its own.
            return {
              items: [
                { ...items[1], sortOrder: 0 },
                song(phone.uuid, 1),
                song(both.uuid, 2),
              ],
            }
          }),
      )

      const { data } = await (await request.get(`/api/schedules/${id}`)).json()
      const played = (data.items as { songId: number }[]).map(
        ({ songId }) => songId,
      )
      expect([...played].sort()).toEqual(
        [b.id, both.id, computer.id, phone.id].sort(),
      )
      expect(played[0]).toBe(b.id)
      expect(data.otherVersions).toBeUndefined()
      const church = (await published(uuid))?.data as Row
      expect(church.items?.map(({ songUuid }) => songUuid)).toEqual(
        played.map((songId) => songs.find((s) => s.id === songId)?.uuid),
      )
    })

    test('songs renamed here as the sync writes what the phone changed in them: both are there', async ({
      request,
    }) => {
      // So many that a helper syncs them (roundLimits), and takes a while.
      const songs: { id: number; uuid: string; title: string }[] = []
      for (let i = 0; i < 150; i++) {
        const title = `E2E Renamed ${i} ${stamp}`
        const saved = await saveSong(request, { title, verses: ['one'] })
        songs.push({ ...saved, title })
      }
      await synced(request)
      const church = await allPublished()
      const before = songs.map(({ uuid }) => church.get(uuid) as Change)
      await phoneChanges('song', before, ({ slides = [] }) => ({
        slides: [...slides, slide('two, by the phone', 1)],
      }))

      // Renamed over and over, until the sync has written them all.
      let isSyncing = true
      const syncing = request
        .post('/api/sync/now')
        .finally(() => (isSyncing = false))
      for (let i = 0; isSyncing; i++) {
        const song = songs[i % songs.length]
        song.title = `${song.title.replace(/, .*/, '')}, by the computer ${i}`
        const renamed = await request.post('/api/songs', {
          data: { id: song.id, title: song.title },
        })
        expect(renamed.ok(), await renamed.text()).toBe(true)
      }
      await syncing
      await synced(request)

      const now = await allPublished()
      const kept = songs.map(({ uuid }) => {
        const { title, slides } = now.get(uuid)?.data as Row
        return { title, verses: versesOf(slides as { content: string }[]) }
      })
      const verses = ['one', 'two, by the phone']
      expect(kept).toEqual(songs.map(({ title }) => ({ title, verses })))
      for (const { id, title } of songs.slice(-5)) {
        const here = await songOnComputer(request, id)
        expect(here.title).toBe(title)
        expect(here.verses).toEqual(verses)
      }
    })

    test('deleted on one side and changed on the other: it stays, with the change', async ({
      request,
    }) => {
      for (const deletedOn of ['computer', 'phone'] as const) {
        const title = `E2E Deleted On The ${deletedOn} ${stamp}`
        const { id, uuid } = await saveSong(request, { title, verses: ['one'] })
        await synced(request)
        const before = (await published(uuid)) as Change
        const kept = `${title}, changed`
        await atTheSameTime(
          request,
          async () => {
            if (deletedOn === 'phone') {
              return saveSong(request, { id, title: kept, verses: ['one'] })
            }
            const deleted = await request.delete(`/api/songs/${id}`)
            expect(deleted.ok()).toBe(true)
          },
          () =>
            deletedOn === 'phone'
              ? phoneChanges('song', before, 'delete')
              : // Changed a minute before the computer deleted it.
                phoneChanges(
                  'song',
                  before,
                  () => ({ title: kept }),
                  Math.floor(Date.now() / 1000) - 60,
                ),
        )
        expect(await published(uuid)).toMatchObject({
          op: 'upsert',
          data: { title: kept },
        })
        const found = await request.get(
          `/api/songs/search?q=${encodeURIComponent(kept)}`,
        )
        expect(
          (await found.json()).data.map((song: Row) => song.title),
        ).toEqual([kept])
      }
    })
  })
