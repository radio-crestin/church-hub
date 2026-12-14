import { expect, test } from '@playwright/test'

/**
 * The web app's install identity (`public/site.webmanifest`, the same file
 * on the hub and on a church PC's server): a fixed `id`, so an installed
 * app stays the same app wherever it was installed from (`/<slug>/songs`,
 * `/present`, a church's page); `start_url` at `/present`, which opens the
 * browser's church (or the guest app) and never the hub's landing at `/`;
 * `scope` the whole site, since every church has its own path.
 */
test('the manifest names a stable id, opens /present and covers every church path', async ({
  request,
}) => {
  const answer = await request.get('/site.webmanifest')
  expect(answer.ok()).toBe(true)
  expect(answer.headers()['content-type']).toContain(
    'application/manifest+json',
  )
  const manifest = await answer.json()
  expect(manifest).toMatchObject({
    id: '/',
    start_url: '/present',
    scope: '/',
    display: 'standalone',
  })

  const page = await (await request.get('/present')).text()
  expect(page).toContain('<link rel="manifest" href="/site.webmanifest" />')
})
