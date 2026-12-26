import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { LIVE, NO_STORE, RELEASE_FILE } from '../src/cdn/cdnCacheControl'
import { EMPTY_RELEASE_STATE, type ReleaseState } from '../src/releases/types'
import cdn from '../src/routes/cdn'
import type { Bindings } from '../src/types'
import { MemoryS3 } from './support/memoryS3'

/**
 * GET /cdn/releases/…: the app's releases and song sources from the hub's own
 * copies. What the app and the website follow never leaves the hub, a
 * pre-release is never the one offered, nothing but the copied files can be
 * read, and a visitor makes the hub fetch nothing.
 */
const realFetch = globalThis.fetch
let s3: MemoryS3
let env: Bindings
let asked: Request[]
let buckets = 0

const SETUP = 'a'.repeat(64)
const DMG = 'b'.repeat(64)
const NEXT = 'c'.repeat(64)
const SONGS = 'd'.repeat(64)
const stored = (sha256: string, storedAs: string) => ({ sha256, size: 5, storedAs })

const STATE: ReleaseState = {
  ...EMPTY_RELEASE_STATE,
  latest: 'v1.0.0',
  releases: [
    {
      tag: 'v1.1.0',
      prerelease: true,
      publishedAt: '2026-12-02T00:00:00Z',
      notes: 'next',
      files: { 'app.dmg': stored(NEXT, 'app.dmg') },
      updater: {
        sha256: 'e'.repeat(64),
        version: '1.1.0',
        notes: '',
        pubDate: '',
        platforms: { 'darwin-aarch64': { signature: 'no', file: 'app.dmg' } },
      },
    },
    {
      tag: 'v1.0.0',
      prerelease: false,
      publishedAt: '2026-12-01T00:00:00Z',
      notes: 'now',
      files: {
        'setup-v-1.0.0.exe': stored(SETUP, 'setup-v-1.0.0.exe'),
        'Church.Hub_1.0.0_x64-setup.exe': stored(SETUP, 'setup-v-1.0.0.exe'),
        'app.dmg': stored(DMG, 'app.dmg'),
      },
      updater: {
        sha256: 'f'.repeat(64),
        version: '1.0.0',
        notes: 'now',
        pubDate: '2026-12-01T00:00:00Z',
        platforms: {
          'windows-x86_64': { signature: 'signed', file: 'Church.Hub_1.0.0_x64-setup.exe' },
        },
      },
    },
  ],
  songs: { 'songs.json': stored(SONGS, 'songs.json') },
}

const put = (key: string, body: string) =>
  s3.objects.set(`${env.S3_BUCKET}/${key}`, new TextEncoder().encode(body))

beforeEach(() => {
  s3 = new MemoryS3()
  asked = []
  // Its own bucket: the record read last is remembered by bucket.
  env = {
    PUBLIC_BASE_URL: 'https://hub.test/api',
    S3_ENDPOINT: 'https://s3.test',
    S3_BUCKET: `releases-${++buckets}`,
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
  } as Bindings
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    asked.push(request.clone())
    return s3.handle(request)
  }) as typeof fetch
  put('releases/state.json', JSON.stringify(STATE))
  put(`releases/files/${SETUP}/setup-v-1.0.0.exe`, 'setup')
  put(`releases/files/${SONGS}/songs.json`, '{"a"}')
  put('sync-state/secret.bin', 'secret')
})

afterEach(() => {
  globalThis.fetch = realFetch
})

const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  cdn.request(`https://hub.test/cdn/releases/${path}`, { method, headers }, env)

describe('what the app and the website ask', () => {
  test('latest.json offers the promoted version, never the pre-release, from the hub', async () => {
    const response = await get('latest.json')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe(LIVE)
    expect(await response.json()).toEqual({
      version: '1.0.0',
      notes: 'now',
      pub_date: '2026-12-01T00:00:00Z',
      platforms: {
        'windows-x86_64': {
          signature: 'signed',
          url: `https://hub.test/cdn/releases/files/${SETUP}/setup-v-1.0.0.exe`,
        },
      },
    })
  })

  test.each(['index.json', 'notes.json'])('%s lists every version, the pre-release marked, and revalidates', async (list) => {
    const response = await get(list)
    const { latest, releases } = await response.json()
    expect(latest).toBe('v1.0.0')
    expect(releases.map((r: { tag: string; prerelease: boolean }) => [r.tag, r.prerelease])).toEqual([
      ['v1.1.0', true],
      ['v1.0.0', false],
    ])
    const again = await get(list, { 'If-None-Match': response.headers.get('ETag') ?? '' })
    expect(again.status).toBe(304)
    expect(releases[1].notes ?? releases[1].files[0]).toEqual(
      list === 'notes.json' ? 'now' : { name: 'setup-v-1.0.0.exe', size: 5 }
    )
  })

  test.each([
    ['latest/setup.exe', `${SETUP}/setup-v-1.0.0.exe`],
    ['latest/setup-v-1.0.0.exe', `${SETUP}/setup-v-1.0.0.exe`],
    ['v1.0.0/Church.Hub_1.0.0_x64-setup.exe', `${SETUP}/setup-v-1.0.0.exe`],
    ['v1.1.0/app.dmg', `${NEXT}/app.dmg`],
    ['latest/app.dmg', `${DMG}/app.dmg`],
    ['song-sources/songs.json', `${SONGS}/songs.json`],
  ])('%s leads to the file it stands for now', async (path, file) => {
    const response = await get(path)
    expect(response.status).toBe(302)
    expect(response.headers.get('Cache-Control')).toBe(LIVE)
    const target = new URL(response.headers.get('Location') ?? '', `https://hub.test/cdn/releases/${path}`)
    expect(target.href).toBe(`https://hub.test/cdn/releases/files/${file}`)
  })

  test('a file is kept for a year, read with the service’s keys, in ranges too', async () => {
    const whole = await get(`files/${SETUP}/setup-v-1.0.0.exe`)
    expect(whole.status).toBe(200)
    expect(await whole.text()).toBe('setup')
    expect(whole.headers.get('Cache-Control')).toBe(RELEASE_FILE)
    expect(whole.headers.get('Content-Disposition')).toBe('attachment')
    expect(asked.at(-1)?.headers.get('Authorization')).toContain('AWS4-HMAC-SHA256')
    const part = await get(`files/${SETUP}/setup-v-1.0.0.exe`, { Range: 'bytes=1-2' })
    expect(part.status).toBe(206)
    expect(await part.text()).toBe('et')
    // Node's fetch adds it to a range itself: here too, the signature would not match.
    expect(asked.at(-1)?.headers.has('Accept-Encoding')).toBe(false)
  })
})

describe('what nobody gets', () => {
  test.each([
    'state.json',
    'files/state.json',
    `files/${SETUP}`,
    `files/${SETUP}/..%2f..%2fstate.json`,
    `files/${SETUP}/a/b`,
    'files/../state.json',
    '../sync-state/secret.bin',
    'v9.9.9/app.dmg',
    'latest/constructor',
    'song-sources/__proto__',
    'latest/nothing.exe',
    '',
  ])('%s: nothing, and nobody caches it', async (path) => {
    const response = await get(path)
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe(NO_STORE)
    expect(s3.requests.filter((line) => !line.endsWith('/releases/state.json'))).toEqual([])
  })

  test('many visitors cost the bucket one read, and never reach another host', async () => {
    await Promise.all(
      Array.from({ length: 50 }, (_, i) => get(i % 2 ? 'latest.json' : 'latest/setup.exe'))
    )
    expect(asked.map((request) => request.url)).toEqual([
      `https://s3.test/${env.S3_BUCKET}/releases/state.json`,
    ])
  })
})

test('before the first copy there is no version; a failing bucket is a 502', async () => {
  s3.objects.clear()
  expect((await get('latest.json')).status).toBe(404)
  env = { ...env, S3_BUCKET: 'failing' }
  s3.failWith = 400
  expect((await get('index.json')).status).toBe(502)
})
