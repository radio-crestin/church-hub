import { gunzipSync } from 'node:zlib'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { presentedSlides, shownSlide } from './helpers/presented-song'
import { SYNC_BUCKET, SyncService } from './helpers/sync-service'
import { SECRET_SETTINGS } from '../../server/src/service/secret-store/secretSettingFields'

/**
 * Cloud sync (T-171): churchhub-backend's sync service, self-hosted on Bun
 * against an S3 stand-in, with this server as the church PC and a "phone"
 * calling the service with its own device token. Reads go straight to the
 * bucket; every write goes through the service, which checks it.
 */

interface Ref {
  seq: number
  key: string
}
interface Head {
  seq: number
  snapshot: Ref | null
  segments: Ref[]
}
interface Change {
  type: string
  uuid: string
  op: 'upsert' | 'delete'
  version: number
  data?: { uuid: string; title?: string; updatedAt: number }
}

const s3 = new FakeS3()
const service = new SyncService()

async function readHead(readUrl: string): Promise<Head> {
  const response = await fetch(`${readUrl}/head.json`)
  expect(response.status).toBe(200)
  return (await response.json()) as Head
}

async function readGzip<T>(url: string): Promise<T> {
  const response = await fetch(url)
  expect(response.status).toBe(200)
  return JSON.parse(
    gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8'),
  ) as T
}

/** Every change published after the head's snapshot, oldest first. */
async function publishedChanges(readUrl: string): Promise<Change[][]> {
  const head = await readHead(readUrl)
  const segments = []
  for (const ref of head.segments) {
    segments.push(
      (await readGzip<{ changes: Change[] }>(`${readUrl}/${ref.key}`)).changes,
    )
  }
  return segments
}

/** Runs sync cycles until `check` holds (one may already be running). */
async function syncUntil(
  request: APIRequestContext,
  check: () => Promise<boolean>,
): Promise<void> {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        return check()
      },
      { timeout: 30_000, intervals: [300, 500, 1000] },
    )
    .toBe(true)
}

async function songTitle(request: APIRequestContext, id: number) {
  const res = await request.get(`/api/songs/${id}`)
  return (await res.json()).data.title as string
}

function changesUrl(churchId: string): string {
  return `${service.url}/sync/churches/${churchId}/changes`
}

/** A synced song's fields, none of them set (types.ts LibrarySong). */
const EMPTY_SONG_FIELDS = {
  categoryUuid: null,
  groupUuid: null,
  sourceFilename: null,
  author: null,
  copyright: null,
  ccli: null,
  tempo: null,
  timeSignature: null,
  theme: null,
  altTheme: null,
  hymnNumber: null,
  keyLine: null,
  presentationOrder: null,
  tagUuids: [],
  presentationCount: 0,
  lastPresentedAt: null,
  lastManualEdit: null,
}

/** A device token for a new user who may add songs. */
async function songAuthorToken(request: APIRequestContext): Promise<string> {
  const user = await request.post('/api/users', {
    data: {
      name: `E2E Cloud Author ${Date.now()}`,
      permissions: ['songs.view', 'songs.create'],
    },
  })
  const userId = (await user.json()).data.user.id as number
  const device = await request.post('/api/sync/cloud/devices', {
    data: { userId, name: 'E2E author phone' },
  })
  return (await device.json()).data.token
}

/** The PC's id of the song titled `title`, once it has one. */
async function localSongId(request: APIRequestContext, title: string) {
  const res = await request.get(
    `/api/songs/search?q=${encodeURIComponent(title)}`,
  )
  const hits = (await res.json()).data as { id: number; title: string }[]
  return hits.find((hit) => hit.title === title)?.id
}

async function phoneWrite(churchId: string, token: string, changes: unknown) {
  const response = await fetch(changesUrl(churchId), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ changes }),
  })
  return { status: response.status, body: await response.json() }
}

test.describe
  .serial('Cloud sync', () => {
    test.setTimeout(120_000)

    let churchId = ''
    let readUrl = ''
    let songId = 0
    let songUuid = ''
    let phone = { deviceId: '', token: '' }

    test.beforeAll(async () => {
      s3.signedWritesOnly = true
      await s3.start()
      // Snapshots only when a test asks for one: the first upload of the
      // suite's library is ~50 segments, and the checks read the segments.
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await service.dispose()
      await s3.stop()
    })

    test('the PC registers as a guest church and publishes each edit as a small segment; only the path reads it, nothing in its state reads without the secret', async ({
      request,
    }) => {
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      ;({ churchId, readUrl } = (await connected.json()).data)
      // churches/<churchId>-<256-bit secret>: knowing the path is the read right.
      expect(readUrl).toMatch(
        new RegExp(
          `^${s3.endpoint}/${SYNC_BUCKET}/churches/${churchId}-[A-Za-z0-9_-]{43}$`,
        ),
      )

      const status = (await (await request.get('/api/sync/status')).json()).data
      expect(status).toMatchObject({
        enabled: true,
        transport: 'cloud',
        connected: true,
        cloud: { churchId },
      })

      const title = `E2E Cloud ${Date.now()}`
      const created = await request.post('/api/songs', {
        data: {
          title,
          slides: [{ content: 'one', sortOrder: 0, label: 'V1' }],
        },
      })
      songId = (await created.json()).data.id
      await syncUntil(request, async () => {
        const segments = await publishedChanges(readUrl)
        const change = segments.flat().find((c) => c.data?.title === title)
        if (change) songUuid = change.uuid
        return change !== undefined
      })

      const renamed = `${title} renamed`
      await request.post('/api/songs', { data: { id: songId, title: renamed } })
      await syncUntil(request, async () => {
        const last = (await publishedChanges(readUrl)).at(-1) ?? []
        // Only the diff travels: the renamed song, not the library.
        return (
          last.length === 1 &&
          last[0].uuid === songUuid &&
          last[0].data?.title === renamed
        )
      })
      await test.step('anyone reads the church path; nobody lists the bucket or writes to it anonymously', async () => {
        const head = await fetch(`${readUrl}/head.json`)
        expect(head.status).toBe(200)
        const etag = head.headers.get('etag') ?? ''
        const unchanged = await fetch(`${readUrl}/head.json`, {
          headers: { 'If-None-Match': etag },
        })
        expect(unchanged.status).toBe(304)

        const listing = await fetch(
          `${s3.endpoint}/${SYNC_BUCKET}?list-type=2&prefix=churches/`,
        )
        expect(listing.status).toBe(403)
        const anonymousWrite = await fetch(`${readUrl}/head.json`, {
          method: 'PUT',
          body: '{}',
        })
        expect(anonymousWrite.status).toBe(403)
      })
      await test.step('the church’s state sits in the bucket sealed', async () => {
        // No database: devices, users and versions live in one object, here
        // in the public bucket itself, encrypted with the service's secret.
        const state = await fetch(
          `${s3.endpoint}/${SYNC_BUCKET}/sync-state/${churchId}.bin`,
        )
        expect(state.status).toBe(200)
        const bytes = Buffer.from(await state.arrayBuffer())
        expect(bytes.length).toBeGreaterThan(100)
        expect(() => gunzipSync(bytes)).toThrow()
        const text = bytes.toString('latin1')
        for (const plain of [churchId, songUuid, 'tokenHash', 'versions']) {
          expect(text).not.toContain(plain)
        }
      })
    })

    test('a phone writes with its user’s permissions; the PC applies its edit', async ({
      request,
    }) => {
      const user = await request.post('/api/users', {
        data: {
          name: `E2E Cloud Editor ${Date.now()}`,
          permissions: ['songs.view', 'songs.edit'],
        },
      })
      const userId = (await user.json()).data.user.id as number
      const device = await request.post('/api/sync/cloud/devices', {
        data: { userId, name: 'E2E phone' },
      })
      expect(device.status()).toBe(201)
      const minted = (await device.json()).data
      expect(minted).toMatchObject({ churchId, readUrl })
      phone = { deviceId: minted.deviceId, token: minted.token }

      // The PC has sent all it queued (an edit queued in the second a cycle
      // starts goes out once more), so the version read here is the latest.
      await syncUntil(
        request,
        async () =>
          (await (await request.get('/api/sync/status')).json()).data
            .pendingCount === 0,
      )
      const latest = (await publishedChanges(readUrl))
        .flat()
        .filter((c) => c.uuid === songUuid)
        .at(-1) as Change
      const phoneTitle = `${latest.data?.title} (phone)`
      const edit = {
        type: 'song',
        uuid: songUuid,
        op: 'upsert',
        baseVersion: latest.version,
        data: {
          ...latest.data,
          title: phoneTitle,
          updatedAt: Math.floor(Date.now() / 1000) + 5,
        },
      }
      const accepted = await phoneWrite(churchId, phone.token, [edit])
      expect(accepted.status).toBe(200)
      expect(accepted.body.versions).toEqual([
        { type: 'song', uuid: songUuid, version: accepted.body.seq },
      ])

      // Compacted before the PC pulls it: the PC catches up from the
      // snapshot (any device's token may ask for one).
      const compacted = await fetch(
        `${service.url}/sync/churches/${churchId}/compact`,
        { method: 'POST', headers: { Authorization: `Bearer ${phone.token}` } },
      )
      expect((await compacted.json()).snapshotSeq).toBe(accepted.body.seq)
      expect((await readHead(readUrl)).segments).toEqual([])

      await syncUntil(
        request,
        async () => (await songTitle(request, songId)) === phoneTitle,
      )

      // Not allowed: this user may edit songs, not create them.
      const newUuid = `e2e${Date.now()}`
      const created = await phoneWrite(churchId, phone.token, [
        {
          type: 'song',
          uuid: newUuid,
          op: 'upsert',
          baseVersion: 0,
          data: { uuid: newUuid, title: 'Nope', updatedAt: 1 },
        },
      ])
      expect(created.status).toBe(403)
      expect(created.body.code).toBe('forbidden')
      expect(created.body.rejected[0].permission).toBe('songs.create')

      // Made on an older version: someone changed the row first.
      const stale = await phoneWrite(churchId, phone.token, [edit])
      expect(stale.status).toBe(409)
      expect(stale.body.conflicts).toEqual([
        { type: 'song', uuid: songUuid, version: accepted.body.seq },
      ])
    })

    test('a song on the screens takes the phone’s edits at once, still on its slide', async ({
      request,
    }) => {
      const words = ['Întâi', 'Al doilea', 'Al treilea']
      const title = `E2E On Screen ${Date.now()}`
      const created = await request.post('/api/songs', {
        data: {
          title,
          slides: words.map((word, sortOrder) => ({
            content: `<p>${word}</p>`,
            label: `V${sortOrder + 1}`,
            sortOrder,
          })),
        },
      })
      const id = (await created.json()).data.id as number
      const published = async () =>
        (await publishedChanges(readUrl))
          .flat()
          .filter((change) => change.data?.title === title)
          .at(-1)
      await syncUntil(request, async () => (await published()) !== undefined)

      interface Slide {
        content: string
        sortOrder: number
      }
      /** The phone saves the song with these slides; its new version. */
      const phoneSaves = async (
        from: Change,
        change: (s: Slide[]) => Slide[],
      ) => {
        const { slides } = from.data as unknown as { slides: Slide[] }
        const data = {
          ...from.data,
          slides: change(slides).map((slide, sortOrder) => ({
            ...slide,
            sortOrder,
          })),
          updatedAt: (from.data?.updatedAt ?? 0) + 5,
        } as Change['data']
        const saved = await phoneWrite(churchId, phone.token, [
          {
            type: 'song',
            uuid: from.uuid,
            op: 'upsert',
            baseVersion: from.version,
            data,
          },
        ])
        expect(saved.status, JSON.stringify(saved.body)).toBe(200)
        return { ...from, version: saved.body.seq as number, data }
      }

      await request.post('/api/presentation/temporary-song', {
        data: { songId: id, slideIndex: 1 },
      })
      try {
        const corrected = await phoneSaves(
          (await published()) as Change,
          (slides) =>
            slides.map((slide, at) =>
              at === 1
                ? { ...slide, content: '<p>Al doilea, corectat</p>' }
                : slide,
            ),
        )
        await syncUntil(
          request,
          async () =>
            (await shownSlide(request)) === '<p>Al doilea, corectat</p>',
        )

        // A verse more before it: the screens stay on the words they show.
        await phoneSaves(corrected, ([first, ...rest]) => [
          { ...first, content: '<p>Un vers nou</p>' },
          first,
          ...rest,
        ])
        await syncUntil(
          request,
          async () => (await presentedSlides(request)).length === 4,
        )
        expect(await shownSlide(request)).toBe('<p>Al doilea, corectat</p>')
        await request.post('/api/presentation/navigate-temporary', {
          data: { direction: 'next', requestTimestamp: Date.now() },
        })
        expect(await shownSlide(request)).toBe('<p>Al treilea</p>')
      } finally {
        await request.post('/api/presentation/clear-temporary')
        await request.delete(`/api/songs/${id}`)
      }
    })

    test('a change that can’t be applied whole is left out, and the rest still applies', async ({
      request,
    }) => {
      await test.step('a song with many slides goes in whole; one over the cap is left out', async () => {
        const token = await songAuthorToken(request)
        const run = Date.now()
        const song = (title: string, slideCount: number) => ({
          type: 'song',
          uuid: `e2e-slides-${slideCount}-${run}`,
          op: 'upsert',
          baseVersion: 0,
          data: {
            uuid: `e2e-slides-${slideCount}-${run}`,
            title,
            ...EMPTY_SONG_FIELDS,
            createdAt: Math.floor(run / 1000),
            updatedAt: Math.floor(run / 1000),
            slides: Array.from({ length: slideCount }, (_, n) => ({
              content: `<p>Strofa ${n + 1}</p>`,
              chords: null,
              label: null,
              notes: null,
              styleOverrides: null,
              sortOrder: n,
            })),
          },
        })
        const long = song(`E2E Many Slides ${run}`, 250)
        const tooLong = song(`E2E Too Many Slides ${run}`, 1001)
        const after = song(`E2E After The Long Ones ${run}`, 1)
        const written = await phoneWrite(churchId, token, [
          long,
          tooLong,
          after,
        ])
        expect(written.status, JSON.stringify(written.body)).toBe(200)

        const localId = (title: string) => localSongId(request, title)
        await syncUntil(
          request,
          async () => (await localId(after.data.title)) !== undefined,
        )
        const longId = await localId(long.data.title)
        expect(longId).toBeDefined()
        const slides = (
          await (await request.get(`/api/songs/${longId}`)).json()
        ).data.slides as { content: string; sortOrder: number }[]
        expect(slides).toHaveLength(250)
        expect(slides.at(-1)).toMatchObject({
          content: '<p>Strofa 250</p>',
          sortOrder: 249,
        })
        expect(await localId(tooLong.data.title)).toBeUndefined()
        // Nothing wedged: the PC's next cycles succeed.
        const cycle = await request.post('/api/sync/now')
        expect(cycle.status(), await cycle.text()).toBe(200)
      })
      await test.step('a song missing fields gets their defaults; one with no title is left out', async () => {
        const token = await songAuthorToken(request)
        const run = Date.now()
        const at = Math.floor(run / 1000)
        // Loose on purpose: these records leave out fields a song needs.
        const upsert = (uuid: string, fields: Record<string, unknown>) => {
          const data: { uuid: string } & Record<string, unknown> = {
            uuid,
            ...fields,
          }
          return { type: 'song', uuid, op: 'upsert', baseVersion: 0, data }
        }
        // As an older or another device might write it: no presentationCount,
        // no createdAt, a slide with no sortOrder.
        const sparse = upsert(`e2e-sparse-${run}`, {
          title: `E2E Sparse Song ${run}`,
          updatedAt: at,
          slides: [{ content: '<p>Fără numărătoare</p>' }],
        })
        // No title: songs.title has no default, so it can't be written.
        const invalid = upsert(`e2e-untitled-${run}`, {
          ...EMPTY_SONG_FIELDS,
          createdAt: at,
          updatedAt: at,
          slides: [],
        })
        const next = upsert(`e2e-after-invalid-${run}`, {
          title: `E2E After The Invalid One ${run}`,
          ...EMPTY_SONG_FIELDS,
          createdAt: at,
          updatedAt: at,
          slides: [],
        })
        const songCount = async () =>
          (await (await request.get('/api/songs?limit=1')).json()).data
            .total as number
        const before = await songCount()
        const written = await phoneWrite(churchId, token, [
          sparse,
          invalid,
          next,
        ])
        expect(written.status, JSON.stringify(written.body)).toBe(200)

        await syncUntil(
          request,
          async () =>
            (await localSongId(request, next.data.title as string)) !==
            undefined,
        )
        const sparseId = await localSongId(request, sparse.data.title as string)
        expect(sparseId).toBeDefined()
        const stored = (
          await (await request.get(`/api/songs/${sparseId}`)).json()
        ).data
        expect(stored.presentationCount).toBe(0)
        expect(stored.slides).toMatchObject([
          { content: '<p>Fără numărătoare</p>', sortOrder: 0 },
        ])
        // The untitled one is left out: two songs came in, not three.
        expect(await songCount()).toBe(before + 2)
        // The cycle after it succeeds: nothing wedged.
        const cycle = await request.post('/api/sync/now')
        expect(cycle.status(), await cycle.text()).toBe(200)
        const status = (await (await request.get('/api/sync/status')).json())
          .data
        expect(status.lastError ?? null).toBeNull()
      })
    })

    test('revoking the phone moves the church to a new secret path, and the PC follows', async ({
      request,
    }) => {
      const oldReadUrl = readUrl
      const revoked = await request.delete(
        `/api/sync/cloud/devices/${phone.deviceId}`,
      )
      expect(revoked.status()).toBe(200)
      readUrl = (await revoked.json()).data.readUrl
      expect(readUrl).not.toBe(oldReadUrl)

      expect((await fetch(`${oldReadUrl}/head.json`)).status).toBe(404)
      const refused = await phoneWrite(churchId, phone.token, [
        {
          type: 'song',
          uuid: songUuid,
          op: 'delete',
          baseVersion: 0,
          deletedAt: 1,
        },
      ])
      expect(refused.status).toBe(401)

      // The new path starts from a snapshot of the whole library.
      const head = await readHead(readUrl)
      expect(head.snapshot).not.toBeNull()
      const snapshot = await readGzip<{
        songs: { uuid: string; title: string }[]
      }>(`${readUrl}/${head.snapshot?.key}`)
      expect(snapshot.songs.find((s) => s.uuid === songUuid)?.title).toBe(
        await songTitle(request, songId),
      )

      const again = `E2E Cloud after rotation ${Date.now()}`
      await request.post('/api/songs', { data: { id: songId, title: again } })
      await syncUntil(request, async () =>
        (await publishedChanges(readUrl))
          .flat()
          .some((c) => c.uuid === songUuid && c.data?.title === again),
      )
    })

    test('no secret is ever part of a sync change; a deleted song is published as a delete', async ({
      request,
    }) => {
      // Secrets stay on this computer (service/secret-store): saved keys,
      // the rows holding them and anything sealed never reach the service.
      const keys = {
        ai: 'church-ai-key-never-synced-0123',
        gemini: 'church-gemini-key-never-synced-0123',
      }
      // The legacy AI row (no feature reads it) and live translation's:
      // restored afterwards, as later specs on this server expect no key.
      const saved = [
        ['ai_search_config', { provider: 'openai', apiKey: keys.ai }],
        ['live_translation_settings', { geminiApiKey: keys.gemini }],
      ] as const
      const originals = new Map<string, string | null>()
      for (const [key, value] of saved) {
        const before = await request.get(`/api/settings/app_settings/${key}`)
        originals.set(key, (await before.json()).data?.value ?? null)
        const written = await request.post('/api/settings/app_settings', {
          data: { key, value: JSON.stringify(value) },
        })
        expect(written.ok()).toBe(true)
      }
      try {
        const title = `E2E Cloud secrets ${Date.now()}`
        await request.post('/api/songs', { data: { id: songId, title } })
        await syncUntil(request, async () =>
          (await publishedChanges(readUrl))
            .flat()
            .some((c) => c.data?.title === title),
        )

        // Everything the service published or keeps readable in the bucket.
        const published = [...s3.objects]
          .filter(([path]) => !path.includes('/sync-state/'))
          .map(([, bytes]) => {
            try {
              return gunzipSync(bytes).toString('utf8')
            } catch {
              return bytes.toString('utf8')
            }
          })
          .join('\n')
        const secretRows = [
          ...Object.keys(SECRET_SETTINGS),
          'server_secrets',
          'live_translation_host_key',
          'remote_access_host_key',
        ]
        for (const forbidden of [
          ...Object.values(keys),
          ...secretRows,
          'enc:v1:',
        ]) {
          expect(published, forbidden).not.toContain(forbidden)
        }
        const types = new Set(
          (await publishedChanges(readUrl)).flat().map((c) => c.type),
        )
        for (const row of secretRows) expect(types.has(row)).toBe(false)
      } finally {
        for (const [key, value] of originals) {
          await (value === null
            ? request.delete(`/api/settings/app_settings/${key}`)
            : request.post('/api/settings/app_settings', {
                data: { key, value },
              }))
        }
      }
      await test.step('a deleted song is published as a delete', async () => {
        expect((await request.delete(`/api/songs/${songId}`)).ok()).toBe(true)
        await syncUntil(request, async () =>
          (await publishedChanges(readUrl))
            .flat()
            .some((c) => c.uuid === songUuid && c.op === 'delete'),
        )
      })
    })
  })
