import { expect, test } from '@playwright/test'

/**
 * Caching on the computer's own server: the client's hashed files are kept a
 * year, every other file is revalidated (a 304 while unchanged), and devices
 * on the network get them gzipped while this computer gets them as they are.
 */

test("client files: hashed ones kept a year, the rest revalidated with a 304, gzipped to the network's devices only", async ({
  request,
  baseURL,
}) => {
  const page = await request.get('/')
  expect(page.headers()['cache-control']).toBe('no-cache')
  const tag = page.headers().etag
  expect(tag).toBeTruthy()
  const again = await request.get('/', { headers: { 'If-None-Match': tag } })
  expect(again.status()).toBe(304)

  const script = (await page.text()).match(/\/assets\/[^"']+\.js/)?.[0] ?? ''
  expect(script).toBeTruthy()
  const local = await request.get(script, {
    headers: { 'Accept-Encoding': 'gzip' },
  })
  expect(local.headers()['cache-control']).toBe(
    'public, max-age=31536000, immutable',
  )
  expect(local.headers()['content-encoding']).toBeUndefined()

  const manifest = await request.get('/site.webmanifest')
  expect(manifest.headers()['cache-control']).toBe('no-cache')
  expect(manifest.headers()['content-type']).toBe('application/manifest+json')

  const port = new URL(baseURL ?? '').port
  const lan = await request.get(script, {
    headers: { 'Accept-Encoding': 'gzip', Host: `192.168.1.20:${port}` },
  })
  expect(lan.headers()['content-encoding']).toBe('gzip')
  expect(Number(lan.headers()['content-length'])).toBeLessThan(
    Number(local.headers()['content-length']) / 2,
  )
})
