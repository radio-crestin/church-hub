import { expect, type Request, test } from '@playwright/test'

/**
 * Caching end to end on the computer's own server: the client's hashed
 * files are kept a year, every other file is revalidated (a 304 while
 * unchanged), devices on the network get them gzipped, and the songs page
 * opened again within a minute asks the server for no song list it already
 * has (the websocket refreshes them when they change). Each check logs what
 * it measured, for the PR's numbers.
 */

const isSongList = (request: Request) =>
  /\/api\/songs(\?|$)/.test(request.url())

test.describe('Client files', () => {
  test('hashed files are kept a year, the rest revalidated with a 304', async ({
    request,
  }) => {
    const page = await request.get('/')
    expect(page.headers()['cache-control']).toBe('no-cache')
    const tag = page.headers().etag
    expect(tag).toBeTruthy()
    const again = await request.get('/', { headers: { 'If-None-Match': tag } })
    expect(again.status()).toBe(304)

    const script = (await page.text()).match(/\/assets\/[^"']+\.js/)?.[0]
    expect(script).toBeTruthy()
    const asset = await request.get(script ?? '')
    expect(asset.headers()['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    )

    const manifest = await request.get('/site.webmanifest')
    expect(manifest.headers()['cache-control']).toBe('no-cache')
    expect(manifest.headers()['content-type']).toBe('application/manifest+json')
  })

  test('a device on the network gets them gzipped, this computer as they are', async ({
    request,
    baseURL,
  }) => {
    const page = await request.get('/')
    const script = (await page.text()).match(/\/assets\/[^"']+\.js/)?.[0] ?? ''
    const local = await request.get(script, {
      headers: { 'Accept-Encoding': 'gzip' },
    })
    expect(local.headers()['content-encoding']).toBeUndefined()

    const port = new URL(baseURL ?? '').port
    const lan = await request.get(script, {
      headers: { 'Accept-Encoding': 'gzip', Host: `192.168.1.20:${port}` },
    })
    expect(lan.headers()['content-encoding']).toBe('gzip')
    const plainBytes = Number(local.headers()['content-length'])
    const gzippedBytes = Number(lan.headers()['content-length'])
    test.info().annotations.push({
      type: 'measured',
      description: `${script}: ${plainBytes} B plain, ${gzippedBytes} B gzipped to a LAN device`,
    })
    expect(gzippedBytes).toBeLessThan(plainBytes / 2)
  })
})

test.describe('Songs page', () => {
  test('opened again within a minute, it asks for no song list it already has', async ({
    page,
  }) => {
    const requests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/')) requests.push(request.url())
    })
    await page.goto('/songs')
    await expect(
      page.getByTestId('song-list').or(page.locator('main')),
    ).toBeVisible()
    await page.waitForLoadState('networkidle')
    const firstOpen = requests.length
    const firstLists = requests.filter((url) =>
      /\/api\/songs(\?|$)/.test(url),
    ).length

    await page
      .getByRole('link', { name: /^(Bible|Biblia)\b/ })
      .first()
      .click()
    await page.waitForLoadState('networkidle')
    requests.length = 0
    const lists: Request[] = []
    page.on('request', (request) => {
      if (isSongList(request)) lists.push(request)
    })
    await page
      .getByRole('link', { name: /^(Songs|Cântări)\b/ })
      .first()
      .click()
    await page.waitForLoadState('networkidle')

    test.info().annotations.push({
      type: 'measured',
      description: `songs page: ${firstOpen} API requests (${firstLists} song lists) on open; ${requests.length} API requests (${lists.length} song lists) when opened again`,
    })
    expect(lists).toHaveLength(0)
  })
})

test.describe('Reopening the app', () => {
  test('a reload downloads no client file again', async ({ page }) => {
    await page.goto('/songs')
    await page.waitForLoadState('networkidle')
    // The page as the app left its address (the router adds its search).
    const opened = page.url()
    await page.goto(opened)
    await page.waitForLoadState('networkidle')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.enable')
    const origin = new URL(page.url()).origin
    const fromNetwork = new Map<string, { url: string; status: number }>()
    const fromCache = new Set<string>()
    const bytes = new Map<string, number>()
    // What came over the wire: Chrome reports a revalidated copy as its 200.
    const wireStatus = new Map<string, number>()
    cdp.on('Network.responseReceivedExtraInfo', ({ requestId, statusCode }) => {
      wireStatus.set(requestId, statusCode)
    })
    cdp.on('Network.requestServedFromCache', ({ requestId }) => {
      fromCache.add(requestId)
    })
    cdp.on('Network.responseReceived', ({ requestId, response }) => {
      const { pathname } = new URL(response.url)
      const ownClientFile =
        response.url.startsWith(origin) && !pathname.startsWith('/api/')
      if (ownClientFile && !response.fromDiskCache) {
        fromNetwork.set(requestId, {
          url: response.url,
          status: response.status,
        })
      }
    })
    cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
      bytes.set(requestId, encodedDataLength)
    })
    await page.goto(opened)
    await page.waitForLoadState('networkidle')

    const reached = [...fromNetwork].filter(([id]) => !fromCache.has(id))
    const downloaded = reached.filter(
      ([id, { status }]) => (wireStatus.get(id) ?? status) === 200,
    )
    const total = reached.reduce((sum, [id]) => sum + (bytes.get(id) ?? 0), 0)
    test.info().annotations.push({
      type: 'measured',
      description: `reload: ${reached.length} client-file requests reached the server (${downloaded.length} downloaded in full: ${downloaded.map(([, { url }]) => new URL(url).pathname).join(', ')}), ${total} B`,
    })
    expect(downloaded).toHaveLength(0)
  })
})
