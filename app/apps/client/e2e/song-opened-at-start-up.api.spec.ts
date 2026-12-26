import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * A song opened right after the app starts holds nobody up. Its possible
 * versions come from an index of the whole library, built in short steps
 * after the start; a song opened before it was ready had the server build the
 * rest in one go, answering nothing meanwhile, a slide change included
 * (T-390: 4.3 s with 26,000 songs on a slow computer).
 */

const INDEX_BUILT_LINE = /Library version index: \d+ songs/
const LYRICS =
  '<p>Lumina dimineții răsare peste vale</p><p>și cântecul nostru se înalță departe</p>'

test.describe.configure({ mode: 'serial', timeout: 600_000 })

let server: ExtraServer
let api: APIRequestContext
let opened = 0
let version = 0

/** Two versions of one song, beside the 26,000 songs a new install comes with. */
test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start()
  api = await server.adminRequest()
  const add = async (title: string) => {
    const res = await api.post('/api/songs', {
      data: { title, slides: [{ content: LYRICS, sortOrder: 0 }] },
    })
    expect(res.ok()).toBe(true)
    return (await res.json()).data.id as number
  }
  opened = await add('Lumina dimineții')
  version = await add('Lumina dimineții (altă variantă)')
  await server.stop()
  await server.start()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
})

test('a song opened while the app starts leaves the server free for the others', async () => {
  expect(server.log, 'the index is still being built').not.toMatch(
    INDEX_BUILT_LINE,
  )
  const askedAt = performance.now()
  let answered = false
  const similar = api.get(`/api/songs/${opened}/similar`).then(async (res) => {
    answered = true
    return {
      ms: performance.now() - askedAt,
      songs: (await res.json()).data as { songId: number }[],
    }
  })
  // Everyone else's requests meanwhile: a page, a phone, the next slide.
  let slowestMs = 0
  while (!answered) {
    const from = performance.now()
    expect((await api.get('/api/screens')).ok()).toBe(true)
    slowestMs = Math.max(slowestMs, performance.now() - from)
  }
  const versions = await similar
  expect(versions.songs.map((song) => song.songId)).toContain(version)
  // Not one of them waited for the index: compared with the wait itself, so
  // it says the same on a fast computer and on a busy one.
  expect(
    slowestMs,
    `the slowest other answer, with the versions in after ${Math.round(versions.ms)} ms`,
  ).toBeLessThan(versions.ms / 3)
})
