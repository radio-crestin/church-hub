import { afterEach, describe, expect, mock, test } from 'bun:test'
import cdn from '../src/routes/cdn'
import { cdnCacheControl, IMMUTABLE, LIVE, NO_STORE, SHORT } from '../src/cdn/cdnCacheControl'
import { isPublicKey } from '../src/cdn/isPublicKey'
import type { Bindings } from '../src/types'

/**
 * GET /cdn/<key>: the bucket's public objects on the app's host, cached by
 * kind, read anonymously and only under the public prefixes; private keys,
 * traversal and stored HTML never come out as such. Run with `bun test`
 * from churchhub-backend/.
 */
const env = { S3_ENDPOINT: 'https://s3.test/', S3_BUCKET: 'bucket' } as Bindings
const CHURCH = 'churches/AAAAAAAAAAAAAAAA-' + 'b'.repeat(43)
const realFetch = globalThis.fetch

/** The bucket stand-in: answers `response` and records what it was asked. */
function bucketAnswers(response: () => Response) {
  const seen: Request[] = []
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Request(input, init))
    return response()
  }) as unknown as typeof fetch
  return seen
}

afterEach(() => {
  globalThis.fetch = realFetch
})

const get = (key: string, headers: Record<string, string> = {}, method = 'GET') =>
  cdn.request(`https://hub.test/cdn/${key}`, { method, headers }, env)

describe('cache classes', () => {
  test.each([
    [`${CHURCH}/snap/12-abc.json.gz`, IMMUTABLE],
    [`${CHURCH}/log/13-abcdef.json.gz`, IMMUTABLE],
    [`${CHURCH}/media/${'a'.repeat(64)}`, IMMUTABLE],
    [`${CHURCH}/head.json`, LIVE],
    [`${CHURCH}/media/index.json`, LIVE],
    ['libraries/resurse/shards/abc.json.gz', IMMUTABLE],
    ['libraries/catalog.json', SHORT],
    ['libraries/featured.json', SHORT],
    ['libraries/resurse/manifest.json', SHORT],
    [`${CHURCH}/something-new.json`, NO_STORE],
  ])('%s', (key, expected) => {
    expect(cdnCacheControl(key)).toBe(expected)
  })

  test('immutable objects leave the edge within a day', () => {
    expect(IMMUTABLE).toContain('s-maxage=86400')
  })
})

describe('public keys', () => {
  test.each([
    'sync-state/abc.bin',
    'sync-owners/x/y',
    'accounts/x/account.json',
    'backups/x/1/user.chb',
    `${CHURCH}/../../sync-state/abc.bin`,
    'churches//x',
    'churches/%2e%2e/x',
    'churches',
    '',
  ])('refuses %s', (key) => {
    expect(isPublicKey(key)).toBe(false)
  })
})

describe('GET /cdn/*', () => {
  test('reads the bucket anonymously and answers with the kind’s caching', async () => {
    const seen = bucketAnswers(
      () =>
        new Response('{"seq":1}', {
          headers: {
            'Content-Type': 'application/json',
            ETag: '"e1"',
            'Last-Modified': 'Mon, 07 Dec 2026 00:00:00 GMT',
            'x-amz-meta-secret': 'leak',
          },
        })
    )
    const response = await get(`${CHURCH}/head.json`)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('{"seq":1}')
    expect(seen[0].url).toBe(`https://s3.test/bucket/${CHURCH}/head.json`)
    expect(seen[0].headers.get('Authorization')).toBeNull()
    expect(response.headers.get('Cache-Control')).toBe(LIVE)
    expect(response.headers.get('ETag')).toBe('"e1"')
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('x-amz-meta-secret')).toBeNull()
  })

  test('passes revalidation through: 304 with no body', async () => {
    const seen = bucketAnswers(() => new Response(null, { status: 304, headers: { ETag: '"e1"' } }))
    const response = await get(`${CHURCH}/head.json`, { 'If-None-Match': '"e1"' })
    expect(seen[0].headers.get('If-None-Match')).toBe('"e1"')
    expect(response.status).toBe(304)
    expect(response.headers.get('Cache-Control')).toBe(LIVE)
    expect(await response.text()).toBe('')
  })

  test('passes ranges through for media', async () => {
    const seen = bucketAnswers(
      () =>
        new Response('ab', {
          status: 206,
          headers: { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 0-1/10' },
        })
    )
    const response = await get(`${CHURCH}/media/${'a'.repeat(64)}`, { Range: 'bytes=0-1' })
    expect(seen[0].headers.get('Range')).toBe('bytes=0-1')
    expect(response.status).toBe(206)
    expect(response.headers.get('Content-Range')).toBe('bytes 0-1/10')
    expect(response.headers.get('Content-Type')).toBe('video/mp4')
  })

  test.each(['text/html', 'image/svg+xml', 'application/xml', 'text/xml', 'application/xhtml+xml', null])(
    'never serves a stored page as one (%s): bytes, a download, sandboxed, in no frame',
    async (type) => {
      bucketAnswers(
        () => new Response('<script>x</script>', { headers: type ? { 'Content-Type': type } : {} })
      )
      const response = await get(`${CHURCH}/media/${'a'.repeat(64)}`)
      expect(response.headers.get('Content-Type')).toBe('application/octet-stream')
      expect(response.headers.get('Content-Disposition')).toBe('attachment')
      expect(response.headers.get('Content-Security-Policy')).toBe(
        "sandbox; default-src 'none'; frame-ancestors 'none'"
      )
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    }
  )

  test('what the service publishes stays inline, still sandboxed and in no frame', async () => {
    for (const type of ['image/png', 'video/mp4', 'application/json']) {
      bucketAnswers(() => new Response('x', { headers: { 'Content-Type': type } }))
      const response = await get(`${CHURCH}/media/${'a'.repeat(64)}`)
      expect(response.headers.get('Content-Type')).toBe(type)
      expect(response.headers.get('Content-Disposition')).toBeNull()
      expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
    }
    // Missing objects too.
    const missing = await get('sync-state/abc.bin')
    expect(missing.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
  })

  test('private keys never reach the bucket', async () => {
    const seen = bucketAnswers(() => new Response('secret'))
    for (const key of ['sync-state/abc.bin', 'accounts/x/account.json']) {
      const response = await get(key)
      expect(response.status).toBe(404)
      expect(response.headers.get('Cache-Control')).toBe(NO_STORE)
    }
    expect(seen).toHaveLength(0)
  })

  test('a refused or missing object is a 404 nobody caches; a failing store a 502', async () => {
    bucketAnswers(() => new Response('<Error/>', { status: 403 }))
    const refused = await get(`${CHURCH}/head.json`)
    expect(refused.status).toBe(404)
    expect(refused.headers.get('Cache-Control')).toBe(NO_STORE)
    bucketAnswers(() => new Response('', { status: 503 }))
    expect((await get(`${CHURCH}/head.json`)).status).toBe(502)
  })

  test('HEAD answers the headers only; other methods are refused', async () => {
    bucketAnswers(() => new Response(null, { headers: { 'Content-Length': '9' } }))
    const head = await get(`${CHURCH}/head.json`, {}, 'HEAD')
    expect(head.status).toBe(200)
    expect(head.headers.get('Content-Length')).toBe('9')
    expect((await get(`${CHURCH}/head.json`, {}, 'PUT')).status).toBe(404)
  })

  test('answers a cross-origin preflight', async () => {
    const response = await get(`${CHURCH}/head.json`, {}, 'OPTIONS')
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Range')
  })
})
