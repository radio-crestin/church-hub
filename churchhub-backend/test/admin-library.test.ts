import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createSubmission } from '../src/library/createSubmission'
import { libraryKeys } from '../src/library/libraryKeys'
import { readCuratedLibrary } from '../src/library/readCuratedLibrary'
import { CURATED_SOURCE_ID, type DecidedSubmission } from '../src/library/types'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { BackupHarness, backupEnv } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * The Church Hub Library's curation in the admin panel: only allowlisted
 * admins, CSRF on every change, every call audited; approving or merging
 * publishes the song in the curated library (the service builds it, no
 * PC), rejecting publishes nothing; the featured sources are edited here.
 * Run with `bun test` from churchhub-backend/.
 */
const ADMIN = { sub: 'google-sub-admin', email: 'admin@example.com' }
const CURATOR = { sub: 'google-sub-curator', email: 'curator@example.com' }

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      ADMIN_EMAILS: ADMIN.email,
      LIBRARY_CURATORS: CURATOR.email,
      SYNC_SECRET: 'test-sync-secret',
      SIGNALING_KV: memoryKv() as unknown as KVNamespace,
      S3_ENDPOINT: 'https://s3.test',
      S3_BUCKET: 'library',
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: 'test-access-key',
      S3_SECRET_ACCESS_KEY: 'test-secret-key',
      S3_PUBLIC_URL: 'https://public.test/library',
    })
  )
  harness.install()
})
afterEach(() => harness.restore())

const openSong = (title: string, lyrics: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><song><title>${title}</title><lyrics>[V1]\n ${lyrics}</lyrics></song>`

/** A church's songs, waiting in the queue; their submission ids. */
async function submit(...songs: [string, string][]) {
  const { submissions } = await createSubmission(createSyncStore(harness.env).states, {
    songs: songs.map(([title, lyrics]) => ({ title, xml: openSong(title, lyrics), sourceSongId: null })),
    churchName: 'Biserica Test',
    note: 'From our choir',
  })
  return submissions.map((submission) => submission.id)
}

async function signedInAdmin() {
  const { cookie } = await harness.adminSignIn(ADMIN)
  const session = (await (await harness.adminApi('/session', { cookie })).json()) as { csrfToken: string }
  return { cookie, csrf: session.csrfToken }
}

type Admin = Awaited<ReturnType<typeof signedInAdmin>>

const decide = (admin: Admin, id: string, body: unknown) =>
  harness.adminApi(`/library/submissions/${id}/decision`, { method: 'POST', body, ...admin })

async function queue(admin: Admin) {
  const response = await harness.adminApi('/library/submissions', admin)
  return ((await response.json()) as {
    submissions: {
      id: string
      title: string
      churchName: string
      note: string
      slides: { text: string }[]
      matches: { id: string; title: string; sameLyrics: boolean }[]
    }[]
  }).submissions
}

const library = () => readCuratedLibrary(createSyncStore(harness.env).bucket)

async function decided(id: string) {
  const found = await createSyncStore(harness.env).states.get(libraryKeys.decided(id))
  return found ? (JSON.parse(new TextDecoder().decode(found.bytes)) as DecidedSubmission) : null
}

async function audit(admin: Admin) {
  const { entries } = (await (await harness.adminApi('/audit', admin)).json()) as {
    entries: { admin: string | null; action: string; status: number; before?: unknown; after?: unknown }[]
  }
  return entries
}

test('the library routes refuse anyone who is not a signed-in admin, curators too', async () => {
  const [id] = await submit(['Hymn', 'Holy holy holy'])
  expect((await harness.adminSignIn(CURATOR)).status).toBe(403)
  const routes: [string, string, unknown?][] = [
    ['GET', '/library/submissions'],
    ['GET', '/library/songs?q=hymn'],
    ['POST', `/library/submissions/${id}/decision`, { decision: 'rejected' }],
    ['GET', '/library/featured'],
    ['PUT', '/library/featured', { sources: [] }],
  ]
  for (const cookie of [null, '__Secure-chadmin=forged']) {
    for (const [method, path, body] of routes) {
      const response = await harness.adminApi(path, { method, body, cookie, csrf: 'x' })
      expect(`${method} ${path} ${response.status}`).toBe(`${method} ${path} 403`)
    }
  }
  expect((await queue(await signedInAdmin())).map((s) => s.id)).toEqual([id])
})

test('a decision needs the CSRF token and a same-origin request', async () => {
  const [id] = await submit(['Hymn', 'Holy holy holy'])
  const { cookie, csrf } = await signedInAdmin()
  const reject = (extra: { csrf?: string; headers?: Record<string, string> }) =>
    harness.adminApi(`/library/submissions/${id}/decision`, {
      method: 'POST',
      body: { decision: 'rejected' },
      cookie,
      ...extra,
    })
  expect((await reject({})).status).toBe(403)
  expect((await reject({ csrf: 'wrong' })).status).toBe(403)
  expect((await reject({ csrf, headers: { Origin: 'https://evil.test' } })).status).toBe(403)
  expect(await decided(id)).toBeNull()
  expect((await reject({ csrf })).status).toBe(200)
})

test('an admin approves a song: the service publishes it in the library, audited', async () => {
  const [id] = await submit(['Library Hymn', 'Holy holy holy'])
  const admin = await signedInAdmin()
  const [review] = await queue(admin)
  expect(review).toMatchObject({ title: 'Library Hymn', churchName: 'Biserica Test', note: 'From our choir', matches: [] })
  expect(review.slides.map((slide) => slide.text).join()).toContain('Holy holy holy')

  const approved = await decide(admin, id, { decision: 'approved' })
  expect(approved.status).toBe(200)
  const { librarySongId } = (await approved.json()) as { librarySongId: string }
  const { manifest, readShard } = await library()
  expect(manifest?.songs.map((song) => [song.id, song.title])).toEqual([[librarySongId, 'Library Hymn']])
  const shard = await readShard(manifest!.shards[0])
  expect(shard.songs[0].xml).toContain('Holy holy holy')
  expect(await queue(admin)).toEqual([])
  expect(await decided(id)).toMatchObject({ decision: 'approved', decidedBy: ADMIN.email, librarySongId })
  // Listed: readers find it in the public catalog.
  expect(harness.s3.keys()).toContain(libraryKeys.catalog)

  expect((await audit(admin)).find((e) => e.action === `POST /admin/api/library/submissions/${id}/decision`)).toMatchObject({
    admin: ADMIN.email,
    status: 200,
    before: { title: 'Library Hymn', churchName: 'Biserica Test' },
    after: { decision: 'approved', librarySongId },
  })
})

test('a corrected version is merged into the library song it matches', async () => {
  const [first] = await submit(['Library Hymn', 'Holy holy holy'])
  const admin = await signedInAdmin()
  await decide(admin, first, { decision: 'approved' })
  const [song] = (await library()).manifest!.songs

  const [second] = await submit(['Library Hymn', 'Holy holy holy, Lord God almighty'])
  const [review] = await queue(admin)
  expect(review.matches).toEqual([{ id: song.id, title: 'Library Hymn', sameLyrics: false }])
  const found = (await (await harness.adminApi('/library/songs?q=hymn', admin)).json()) as { songs: unknown[] }
  expect(found.songs).toEqual([{ id: song.id, title: 'Library Hymn' }])

  const unknown = await decide(admin, second, { decision: 'merged', librarySongId: 'no-such-song' })
  expect(unknown.status).toBe(404)
  const merged = await decide(admin, second, { decision: 'merged', librarySongId: song.id })
  expect(merged.status).toBe(200)
  const { manifest, readShard } = await library()
  expect(manifest!.songs.map((entry) => entry.id)).toEqual([song.id])
  expect(manifest!.songs[0].hash).not.toBe(song.hash)
  expect((await readShard(manifest!.shards[0])).songs[0].xml).toContain('Lord God almighty')
  expect(await decided(second)).toMatchObject({ decision: 'merged', librarySongId: song.id })
})

test('a rejected song publishes nothing and keeps the reason', async () => {
  const [id] = await submit(['Not a hymn', 'La la la'])
  const admin = await signedInAdmin()
  const rejected = await decide(admin, id, { decision: 'rejected', reason: 'Not a church song' })
  expect(rejected.status).toBe(200)
  expect((await library()).manifest).toBeNull()
  expect(await decided(id)).toMatchObject({ decision: 'rejected', reason: 'Not a church song', librarySongId: null })
  expect((await decide(admin, id, { decision: 'rejected' })).status).toBe(404)
  expect((await decide(admin, 'x', { decision: 'maybe' })).status).toBe(400)
})

test('an admin edits the featured sources: only published libraries, audited', async () => {
  const admin = await signedInAdmin()
  const curated = { sourceId: CURATED_SOURCE_ID, name: 'Church Hub Library', categoryName: 'Church Hub' }
  const put = (sources: unknown[]) =>
    harness.adminApi('/library/featured', { method: 'PUT', body: { sources }, ...admin })

  const unpublished = await put([curated])
  expect(unpublished.status).toBe(400)
  expect(((await unpublished.json()) as { code: string }).code).toBe('not_published')
  expect((await put([{ ...curated, sourceId: 'AAAAAAAAAAAAAAAA-share1' }])).status).toBe(400)

  const [id] = await submit(['Library Hymn', 'Holy holy holy'])
  await decide(admin, id, { decision: 'approved' })
  expect((await put([curated])).status).toBe(200)
  const read = (await (await harness.adminApi('/library/featured', admin)).json()) as { sources: unknown[] }
  expect(read.sources).toEqual([{ ...curated, description: null, homepage: null, license: null }])
  expect((await put([])).status).toBe(200)

  const edits = (await audit(admin)).filter((e) => e.action === 'PUT /admin/api/library/featured' && e.status === 200)
  // Both in the same millisecond have no order in the log: compare as a set.
  const changes = edits.map((e) => JSON.stringify([e.before, e.after])).sort()
  expect(changes).toEqual(
    [
      [[CURATED_SOURCE_ID], []],
      [[], [CURATED_SOURCE_ID]],
    ]
      .map((change) => JSON.stringify(change))
      .sort()
  )
})
