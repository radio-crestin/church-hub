import { describe, expect, test } from 'bun:test'
import { gzipSync } from 'node:zlib'
import { Hono } from 'hono'
import app from '../src/index'
import { handleSyncError } from '../src/sync/handleSyncError'
import { readJsonBody } from '../src/sync/readJsonBody'

/**
 * /sync bodies may come gzipped (`Content-Encoding: gzip`, what the church
 * PC sends once the service advertises it): decompressed as they stream in,
 * capped on their decompressed size, so a gzip bomb is refused before it
 * inflates. Plain bodies, as released apps send them, still work. Run with
 * `bun test` from churchhub-backend/.
 */

const LIMIT = 64 * 1024
const echo = new Hono()
echo.onError(handleSyncError)
echo.post('/echo', async (c) => c.json({ body: await readJsonBody(c, LIMIT) }))

function post(body: BodyInit, headers: Record<string, string> = {}) {
  return echo.request('https://backend.test/echo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
    duplex: 'half',
  } as RequestInit)
}

/** `bytes` gzipped in pieces, as a stream with no Content-Length. */
function streamed(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let offset = 0
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) return controller.close()
      controller.enqueue(bytes.subarray(offset, offset + 1024))
      offset += 1024
    },
  })
}

const value = { changes: [{ uuid: 'a', title: 'Îndurare, ține-ne' }] }

describe('readJsonBody', () => {
  test('reads a gzipped body, also streamed without a Content-Length', async () => {
    const gzipped = gzipSync(JSON.stringify(value))
    for (const body of [gzipped, streamed(gzipped)]) {
      const response = await post(body, { 'Content-Encoding': 'gzip' })
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ body: value })
    }
  })

  test('still reads a plain body', async () => {
    const response = await post(JSON.stringify(value))
    expect(await response.json()).toEqual({ body: value })
  })

  test('refuses a gzip bomb once it inflates past the limit', async () => {
    // 64 MB of spaces gzip to about 64 KB.
    const bomb = gzipSync(new Uint8Array(64 * 1024 * 1024).fill(32))
    expect(bomb.length).toBeLessThan(LIMIT * 2)
    const response = await post(streamed(bomb), { 'Content-Encoding': 'gzip' })
    expect(response.status).toBe(413)
    expect(await response.json()).toMatchObject({ code: 'too_large' })
  })

  test('refuses a plain body over the limit, and another encoding', async () => {
    expect((await post(' '.repeat(LIMIT + 1))).status).toBe(413)
    const br = await post('{}', { 'Content-Encoding': 'br' })
    expect(br.status).toBe(415)
    expect(await br.json()).toMatchObject({ code: 'unsupported_encoding' })
  })

  test('refuses a body that is not gzip, or not JSON', async () => {
    const notGzip = await post('{"a":1}', { 'Content-Encoding': 'gzip' })
    expect(notGzip.status).toBe(400)
    const notJson = await post(gzipSync('not json'), { 'Content-Encoding': 'gzip' })
    expect(notJson.status).toBe(400)
  })
})

describe('/sync', () => {
  test('advertises gzipped bodies on its answers', async () => {
    const response = await app.request('https://backend.test/sync/churches/abc', {}, {})
    expect(response.headers.get('Accept-Encoding')).toBe('gzip')
  })

  test('caps a gzipped /sync body at 8 MB decompressed', async () => {
    const bomb = gzipSync(new Uint8Array(9 * 1024 * 1024).fill(32))
    const response = await app.request(
      'https://backend.test/sync/churches',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
        body: bomb,
      },
      {}
    )
    expect(response.status).toBe(413)
  })

  test('lets a library manifest past 8 MB reach its own 32 MB limit', async () => {
    const response = await app.request(
      'https://backend.test/sync/libraries/AAAAAAAAAAAAAAAA-share1/manifest',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: ' '.repeat(9 * 1024 * 1024),
      },
      {}
    )
    // Not refused for its size: it gets as far as the missing storage.
    expect(response.status).toBe(503)
  })
})
