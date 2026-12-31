import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { copySongSources } from '../src/node/releases/copySongSources'
import { copyVersions } from '../src/node/releases/copyVersions'
import { FileCopier } from '../src/node/releases/FileCopier'
import { GithubLimitError } from '../src/node/releases/github/readGithub'
import { readReleaseSettings, type ReleaseSettings } from '../src/node/releases/releaseSettings'
import { createReleaseStore, type ReleaseStore } from '../src/node/releases/releaseStore'
import { readSiteSongs } from '../src/node/releases/songSite/readSiteSongs'
import { tidyFiles } from '../src/node/releases/tidyFiles'
import type { ReleaseState } from '../src/releases/types'
import cdn from '../src/routes/cdn'
import type { Bindings } from '../src/types'
import { FakeGithub } from './support/fakeGithub'
import { MemoryS3 } from './support/memoryS3'

/**
 * The hub's copies of the app's releases (src/node/releases), from a GitHub
 * stand-in to a bucket that also holds churches' files: a file that isn't
 * whole is never kept, a version is offered only once it is, no address but
 * GitHub's own is ever asked, and the cleanup touches only what nothing
 * names, under releases/files/.
 */
const DAY_MS = 24 * 60 * 60 * 1000
const realFetch = globalThis.fetch
const settings = readReleaseSettings({
  PUBLIC_BASE_URL: 'https://hub.radiocrestin.ro/api',
}) as ReleaseSettings

let s3: MemoryS3
let github: FakeGithub
let env: Bindings
let store: ReleaseStore
let copier: FileCopier
let elsewhere: string[]
let errors: ReturnType<typeof spyOn>
let buckets = 0

beforeEach(() => {
  s3 = new MemoryS3()
  github = new FakeGithub()
  elsewhere = []
  errors = spyOn(console, 'error').mockImplementation(() => {})
  spyOn(console, 'log').mockImplementation(() => {})
  env = {
    PUBLIC_BASE_URL: 'https://hub.radiocrestin.ro/api',
    S3_ENDPOINT: 'https://s3.test',
    S3_BUCKET: `copies-${++buckets}`,
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
  } as Bindings
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    if (new URL(request.url).host === 's3.test') return s3.handle(request)
    const answer = github.handle(request)
    if (!answer) elsewhere.push(request.url)
    return answer ?? new Response('elsewhere')
  }) as typeof fetch
  store = createReleaseStore(env)
  copier = new FileCopier(settings, store)
})

afterEach(() => {
  globalThis.fetch = realFetch
  // The next file's own spies start from nothing.
  mock.restore()
  // Whatever happened, only GitHub was asked.
  expect(elsewhere).toEqual([])
})

const copy = async () => {
  await copier.refresh()
  await copyVersions(settings, store, copier)
}
const object = (key: string) => s3.objects.get(`${env.S3_BUCKET}/${key}`)
const put = (key: string, body: string) =>
  s3.objects.set(`${env.S3_BUCKET}/${key}`, new TextEncoder().encode(body))
const state = (): ReleaseState => JSON.parse(new TextDecoder().decode(object('releases/state.json')))
const release = (tag: string) => state().releases.find((candidate) => candidate.tag === tag)
const storedFiles = () => s3.keys().filter((key) => key.startsWith('releases/files/'))
const logged = () => errors.mock.calls.flat().join('\n')

describe('a version', () => {
  test('is copied whole, each content once, and then offered from the hub', async () => {
    const dmg = new Uint8Array(20 * 1024 * 1024).fill(7)
    github.publish('1.0.0', { files: { 'church-hub-macos-arm64-v-1.0.0.dmg': dmg, 'church-hub-macos-arm64.dmg': dmg } })
    await copy()

    expect(state().latest).toBe('v1.0.0')
    // Not the signature files, nor GitHub's latest.json: the hub makes its own.
    expect(Object.keys(release('v1.0.0')?.files ?? {}).sort()).toEqual([
      'Church.Hub_1.0.0_x64-setup.exe',
      'church-hub-macos-arm64-v-1.0.0.dmg',
      'church-hub-macos-arm64.dmg',
      'church-hub-windows-x64-v-1.0.0.exe',
      'whats-new-en.mp4',
    ])
    expect(storedFiles()).toHaveLength(3)
    const { sha256, storedAs } = release('v1.0.0')!.files['church-hub-macos-arm64.dmg']
    expect(storedAs).toBe('church-hub-macos-arm64-v-1.0.0.dmg')
    expect(sha256).toBe(createHash('sha256').update(dmg).digest('hex'))
    expect(object(`releases/files/${sha256}/${storedAs}`)).toEqual(dmg)
    // It went up in parts of 8 MB: no whole file is held.
    expect(s3.requests.filter((r) => r.startsWith('PUT') && r.includes(sha256))).toHaveLength(3)

    const answer = await cdn.request('https://hub.test/cdn/releases/latest.json', {}, env)
    const { version, platforms } = await answer.json()
    expect(version).toBe('1.0.0')
    expect(platforms['windows-x86_64'].signature).toBe('signed 1.0.0')
    const file = await cdn.request(platforms['windows-x86_64'].url, {}, env)
    expect(await file.text()).toBe('setup 1.0.0')
  })

  test('published for testing is copied but never offered; promoted, it is offered at the next look', async () => {
    github.publish('1.0.0')
    github.publish('1.1.0', { prerelease: true })
    await copy()
    expect(state().latest).toBe('v1.0.0')
    expect(release('v1.1.0')).toMatchObject({ prerelease: true, updater: { version: '1.1.0' } })

    const writes = s3.requests.length
    await copy()
    expect(s3.requests.slice(writes).filter((r) => /^(PUT|POST|DELETE)/.test(r))).toEqual([])

    github.latest = 'v1.1.0'
    github.releases[0].prerelease = false
    await copy()
    expect(state().latest).toBe('v1.1.0')
  })

  test('withdrawn after it was offered is offered no more, though the one before is not whole', async () => {
    github.publish('1.0.0')
    await copy()
    github.publish('1.1.0')
    await copy()
    expect(state().latest).toBe('v1.1.0')

    // 1.1.0 back to a pre-release, and 1.0.0's file can't be read any more.
    github.latest = 'v1.0.0'
    github.releases.find((candidate) => candidate.tag === 'v1.1.0')!.prerelease = true
    github.releases.find((candidate) => candidate.tag === 'v1.0.0')!.files.delete('latest.json')
    await copy()
    expect(state().latest).toBeNull()
    const answer = await cdn.request('https://hub.test/cdn/releases/latest.json', {}, env)
    expect(answer.status).toBe(404)
  })

  test('promoted with files replaced since (signed) is offered only with the new ones', async () => {
    github.publish('1.0.0')
    const next = github.publish('1.1.0', { prerelease: true, files: { 'app.dmg': 'unsigned' } })
    await copy()
    next.files.set('app.dmg', new TextEncoder().encode('signed'))
    github.latest = 'v1.1.0'
    github.sent.set('v1.1.0/app.dmg', new TextEncoder().encode('sig'))
    await copy()
    expect(state().latest).toBe('v1.0.0')

    github.sent.clear()
    copier = new FileCopier(settings, store)
    await copy()
    expect(state().latest).toBe('v1.1.0')
    const { sha256 } = release('v1.1.0')!.files['app.dmg']
    expect(sha256).toBe(createHash('sha256').update('signed').digest('hex'))
  })

  test.each([
    ['cut short', 'setup 1.1', 'is not whole'],
    ['longer', 'setup 1.1.0 and more', 'is not whole'],
    ['changed on the way', 'SETUP 1.1.0', 'its SHA-256 differs'],
  ])('with a file %s is not offered, and nothing of the file is kept', async (_, sent, why) => {
    github.publish('1.0.0')
    await copy()
    const before = storedFiles()
    github.publish('1.1.0')
    github.sent.set('v1.1.0/Church.Hub_1.1.0_x64-setup.exe', new TextEncoder().encode(sent))
    await copy()
    expect(state().latest).toBe('v1.0.0')
    expect(release('v1.1.0')).toMatchObject({ files: {}, updater: null })
    expect(storedFiles()).toEqual(before)
    expect(s3.uploads.size).toBe(0)
    expect(logged()).toContain(why)
  })

  test('is not offered while its latest.json is missing, of another version, or names a file it lacks', async () => {
    github.publish('1.0.0')
    await copy()
    const next = github.publish('1.1.0')
    const manifest = JSON.parse(new TextDecoder().decode(next.files.get('latest.json')))
    for (const wrong of [
      null,
      { ...manifest, version: '9.9.9' },
      { ...manifest, platforms: { x: { signature: 's', url: 'https://github.com/gone.exe' } } },
    ]) {
      if (wrong) next.files.set('latest.json', new TextEncoder().encode(JSON.stringify(wrong)))
      else next.files.delete('latest.json')
      await copy()
      expect(state().latest).toBe('v1.0.0')
    }
  })
})

describe('what it asks', () => {
  test('a download redirected anywhere but to GitHub is refused, by name in the log, and not followed', async () => {
    github.publish('1.0.0')
    github.redirected.set('v1.0.0/Church.Hub_1.0.0_x64-setup.exe', 'https://evil.test/setup.exe')
    await copy()
    expect(state().latest).toBeNull()
    expect(storedFiles()).toEqual([])
    expect(logged()).toContain('redirects to https://evil.test, which is not allowed')
  })

  test('a file with an address for a name, or none of the versions, is never asked for', async () => {
    github.publish('1.0.0', { files: { '../../evil/repo/x.exe': 'no', 'a b.exe': 'no' } })
    github.releases.push({ tag: 'pr-demos-x', prerelease: true, files: new Map([['demo.mp4', new Uint8Array(3)]]) })
    await copy()
    expect(state().latest).toBe('v1.0.0')
    expect(github.asked.filter((url) => /evil|demo|a%20b/.test(url))).toEqual([])
    expect(new Set(github.asked.map((url) => new URL(url).host))).toEqual(
      new Set(['api.github.com', 'github.com', 'release-assets.githubusercontent.com'])
    )
  })

  test('a visitor makes the hub ask for nothing', async () => {
    github.publish('1.0.0')
    await copy()
    const asked = github.asked.length
    for (const path of ['latest.json', 'index.json', 'v1.0.0/nothing.exe', 'v9.9.9/setup.exe', `files/${'0'.repeat(64)}/x`]) {
      await cdn.request(`https://hub.test/cdn/releases/${path}`, {}, env)
    }
    expect(github.asked).toHaveLength(asked)
  })

  test('a network that lets it out nowhere is said by host, and what is here goes on being offered', async () => {
    github.publish('1.0.0')
    await copy()
    const withGithub = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(new Request(input).url).host === 's3.test') return withGithub(input, init)
      throw new TypeError('fetch failed', { cause: new Error('Proxy response 403') })
    }) as typeof fetch
    await expect(copy()).rejects.toThrow("api.github.com can't be reached: Proxy response 403")
    expect(state().latest).toBe('v1.0.0')
  })

  test("GitHub's limit reached says until when to wait", async () => {
    github.limitedUntil = 2_000_000_000
    const failure = await copy().catch((error) => error)
    expect(failure).toBeInstanceOf(GithubLimitError)
    expect(failure.retryAt).toBe(2_000_000_000_000)
  })

  test("only Church Hub's own hub copies anything", () => {
    expect(readReleaseSettings({ PUBLIC_BASE_URL: 'https://hub.example.org/api' })).toBeNull()
    expect(readReleaseSettings({})).toBeNull()
  })
})

describe('the song site', () => {
  const API = 'https://songs.test/api.php'
  const answers = (body: () => BodyInit) => {
    let asked = 0
    globalThis.fetch = (async () => {
      asked++
      return new Response(body())
    }) as unknown as typeof fetch
    return () => asked
  }

  test('with more pages than it can have is asked for the first only', async () => {
    for (const total_pagini of [100_000, 'many']) {
      const asked = answers(() =>
        JSON.stringify({ paginatie: { total_pagini, total_rezultate: 1 }, rezultate: {} })
      )
      await expect(readSiteSongs(API)).rejects.toThrow(`the site says it has ${Number(total_pagini)} pages`)
      expect(asked()).toBe(1)
    }
  })

  test('with an answer that never ends is left once it is too long, and for good when its time is over', async () => {
    const time = new AbortController()
    const timeout = AbortSignal.timeout.bind(AbortSignal)
    const limits: number[] = []
    const timeouts = spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      limits.push(ms)
      return limits.length === 1 ? time.signal : timeout(ms)
    })
    // Its time is over while it waits to ask again.
    const warnings = spyOn(console, 'warn').mockImplementation(() => time.abort())
    let sent = 0
    answers(
      () =>
        new ReadableStream({
          pull(controller) {
            sent++
            controller.enqueue(new Uint8Array(1024 * 1024))
          },
        })
    )
    try {
      await expect(readSiteSongs(API)).rejects.toThrow()
      expect(warnings.mock.calls.flat().join()).toContain('the answer is longer than')
      expect(warnings).toHaveBeenCalledTimes(1)
      expect(sent).toBeLessThan(10)
      expect(limits[0]).toBe(10 * 60 * 1000)
    } finally {
      timeouts.mockRestore()
      warnings.mockRestore()
    }
  })
})

describe('the song sources', () => {
  const publishSongs = (files: Record<string, string>) => {
    const existing = github.releases.findIndex(({ tag }) => tag === 'song-sources')
    if (existing >= 0) github.releases.splice(existing, 1)
    github.releases.push({
      tag: 'song-sources',
      prerelease: true,
      files: new Map(Object.entries(files).map(([name, text]) => [name, new TextEncoder().encode(text)])),
    })
  }

  test('change together, never while they are being replaced, and one missing for a moment stays', async () => {
    publishSongs({ 'a.chsongs': 'songs 1', 'a.chsongs.sha256': 'one', 'cantari-crestine.json': 'old' })
    expect(await copySongSources(settings, store, copier)).toBe(true)
    expect(Object.keys(state().songs)).toEqual(['a.chsongs', 'a.chsongs.sha256'])

    publishSongs({ 'a.chsongs': 'songs 2', 'a.chsongs.sha256': 'one' })
    github.updatedAt = Date.now() - 30_000
    const before = state()
    expect(await copySongSources(settings, store, copier)).toBe(false)
    expect(state()).toEqual(before)

    github.updatedAt = Date.now() - 10 * 60_000
    publishSongs({ 'a.chsongs': 'songs 2' })
    expect(await copySongSources(settings, store, copier)).toBe(true)
    expect(state().songs['a.chsongs'].sha256).not.toBe(before.songs['a.chsongs'].sha256)
    expect(state().songs['a.chsongs.sha256']).toEqual(before.songs['a.chsongs.sha256'])
  })
})

describe('the cleanup', () => {
  /** What churches and the shared libraries keep in the same bucket, and what looks like ours. */
  const NOT_OURS = [
    'churches/abc/head.json',
    `churches/abc/media/${'a'.repeat(64)}`,
    'libraries/catalog.json',
    `libraries/x/shards/${'b'.repeat(64)}`,
    'releases/notes.txt',
    `releases/files/readme`,
    `releases/files/${'c'.repeat(64)}/deeper/file`,
    `releases/filesystem/${'c'.repeat(64)}/file`,
    `files/${'c'.repeat(64)}/file`,
  ]

  test('keeps Latest, the two before it, the newest pre-release and the song files; the rest goes after a week', async () => {
    for (const key of NOT_OURS) put(key, 'not ours')
    for (const version of ['1.0.0', '1.1.0', '1.2.0']) github.publish(version)
    github.publish('1.3.0', { prerelease: true })
    github.releases.push({ tag: 'song-sources', prerelease: true, files: new Map([['a.chsongs', new TextEncoder().encode('songs')]]) })
    await copy()
    await copySongSources(settings, store, copier)
    const start = Date.now()
    await tidyFiles(store, start)
    expect(state().unused).toEqual({})

    // Four versions later, a year of looks: one a day.
    for (const version of ['1.4.0', '1.5.0', '1.6.0', '1.7.0']) github.publish(version)
    await copy()
    const setupOf = (version: string) => {
      const sha = createHash('sha256').update(`setup ${version}`).digest('hex')
      return Boolean(object(`releases/files/${sha}/church-hub-windows-x64-v-${version}.exe`))
    }
    await tidyFiles(store, start + DAY_MS)
    await tidyFiles(store, start + 7 * DAY_MS)
    expect(['1.0.0', '1.2.0'].map(setupOf)).toEqual([true, true])
    for (let day = 9; day < 365; day += 30) {
      await tidyFiles(store, start + day * DAY_MS)
      await copy()
    }
    expect(['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0'].map(setupOf)).toEqual([
      false, false, false, true, false, true, true, true,
    ])
    // Every file the record names is there.
    for (const files of [...state().releases.map((r) => r.files), state().songs]) {
      for (const { sha256, storedAs } of Object.values(files)) {
        expect(object(`releases/files/${sha256}/${storedAs}`)).toBeDefined()
      }
    }
    for (const key of NOT_OURS) expect(object(key), key).toBeDefined()
    const deleted = s3.requests.filter((request) => request.startsWith('DELETE'))
    expect(deleted.length).toBeGreaterThan(0)
    for (const request of deleted) {
      expect(request).toMatch(new RegExp(`^DELETE /${env.S3_BUCKET}/releases/files/[0-9a-f]{64}/[\\w.-]+$`))
    }
  })

  test('with no record, or one that cannot be read, removes nothing', async () => {
    const path = `${'d'.repeat(64)}/setup.exe`
    put(`releases/files/${path}`, 'x')
    put('releases/state.json', 'not json')
    await expect(tidyFiles(store, Date.now() + 365 * DAY_MS)).rejects.toThrow()
    s3.objects.delete(`${env.S3_BUCKET}/releases/state.json`)
    await tidyFiles(store, Date.now() + 365 * DAY_MS)
    expect(object(`releases/files/${path}`)).toBeDefined()
  })

  test('the store itself refuses any key but a file of the releases', () => {
    for (const path of ['', '../state.json', '../../churches/abc/head.json', `${'a'.repeat(64)}/../../x`, 'churches/abc']) {
      expect(() => store.remove(path), path).toThrow('not a release')
    }
    expect(s3.requests).toEqual([])
  })

  test('uploads left by a hub that stopped are dropped after a day, never a church’s', async () => {
    const start = async (key: string) =>
      s3.handle(new Request(`https://s3.test/${env.S3_BUCKET}/${key}?uploads`, { method: 'POST' }))
    await start(`releases/files/${'a'.repeat(64)}/setup.exe`)
    await start('churches/abc/media/x')
    await store.abortAbandoned(Date.now() + DAY_MS / 2)
    expect(s3.uploads.size).toBe(2)
    await store.abortAbandoned(Date.now() + 2 * DAY_MS)
    expect([...s3.uploads.values()].map(({ key }) => key)).toEqual([`${env.S3_BUCKET}/churches/abc/media/x`])
  })
})
