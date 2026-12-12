import { writeFileSync } from 'node:fs'
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { pcRoomOpen } from './helpers/pc-room-open'
import { PublicAppServer } from './helpers/public-app'
import { relayToService } from './helpers/relay-to-service'
import { SlowNetwork } from './helpers/slow-network'
import { SyncService } from './helpers/sync-service'
import { waitForApp, waitForLibrary } from './helpers/web-app'

/**
 * How soon each kind of page of the web app shows on a phone's slow 4G,
 * served gzipped as nginx serves it: a guest's first visit, a song's link
 * (anonymous, and on a device of its church), and a church member's app,
 * with the PC reachable, on the browser's own server (remote access off),
 * and with the PC gone without closing its room. Each one cold
 * (no service worker, an empty HTTP cache), on a first visit where that is
 * a visitor's (the service worker installing), and warm (a second visit).
 * From the app's marks (markStep): the HTML's loading screen (FCP),
 * `shell-painted` and `content`, and what went over the link before
 * `content`. Prints a table and writes `web-app-boot.json` to the test's
 * output folder; asserts nothing. Opt-in: E2E_BOOT_TIMELINE=1; with
 * E2E_BOOT_HTTP2=1 the web app is served over https with HTTP/2, as the hub
 * serves it (public-app.ts; the link's tunnel per connection:
 * slow-network.ts).
 * docs/web-app-boot-measurements.md.
 */

test.skip(
  !process.env.E2E_BOOT_TIMELINE,
  'A measurement: run it with E2E_BOOT_TIMELINE=1',
)

const HTTP2 = Boolean(process.env.E2E_BOOT_HTTP2)

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve (pc-over-webrtc.spec.ts). Over https, the server's
// certificate is self-signed: accepted, the service worker's included.
test.use({
  launchOptions: {
    args: [
      '--disable-features=WebRtcHideLocalIpsWithMdns',
      ...(HTTP2 ? ['--ignore-certificate-errors'] : []),
    ],
  },
})

type Run = 'cold' | 'first' | 'warm'

interface Visit {
  scenario: string
  run: Run
  /** Ms from the navigation, each: null when the page never marked it. */
  htmlLoadingMs: number | null
  shellPaintedMs: number | null
  contentMs: number
  kBBeforeContent: number
  /** Over the link: an https connection counts once (HTTP/2's tunnel). */
  requestsBeforeContent: number
  /** The page's own requests (Resource Timing), its workers' left out. */
  pageFilesBeforeContent: number
  /** The worker, sqlite-wasm, the seed fixtures, the church's library. */
  heavyBeforeContent: string[]
  /** The app's own marks (markStep), ms from the navigation. */
  steps: Record<string, number>
}

const HEAVY =
  /browserServer\.worker|sqlite3|default-(songs|bibles)\.json|\/churches\/[^/]+\/(snap|log)\//
const QUIET_MS = 2000
/** The relay stops seeing a silent PC within 120 s (SIGNAL_HOST_SEEN_SECONDS). */
const PC_GONE_WAIT_MS = 150_000
const SETTLE_TIMEOUT_MS = 120_000
const CONTENT_TIMEOUT_MS = 600_000

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const network = new SlowNetwork()
const visits: Visit[] = []
let stopRelay = () => {}
let pcGone = false
let songId = 0
let userId = 0
let songLink = ''
let joinUrl = ''

/** Runs sync cycles until the PC has published everything it queued. */
async function publishAll(request: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        const status = (await (await request.get('/api/sync/status')).json())
          .data
        return status.pendingCount
      },
      { timeout: 300_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

async function setRemoteAccess(request: APIRequestContext, enabled: boolean) {
  const res = await request.put('/api/remote-access', { data: { enabled } })
  expect(res.ok()).toBe(true)
}

/** A phone; `cold`: no service worker. Its requests all go over the link. */
async function phone(browser: Browser, run: Run): Promise<BrowserContext> {
  return browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-US',
    proxy: { server: network.url },
    ignoreHTTPSErrors: HTTP2,
    serviceWorkers: run === 'cold' ? 'block' : 'allow',
  })
}

/** The web app's address as served: https with HTTP/2 or plain http. */
const served = (url: string) =>
  HTTP2 ? url.replace(publicApp.url, publicApp.secureUrl) : url

/** A file's name without its build hash. */
const nameOf = (url: string) =>
  (new URL(url).pathname.split('/').pop() ?? url).replace(/-[\w-]{8}(?=\.)/, '')

const lastLinkActivity = () =>
  network.requests.reduce(
    (last, sent) => Math.max(last, sent.delivered.at(-1)?.at ?? sent.startedAt),
    0,
  )

/** Waits until `check` holds or `ms` passed; whether it held. */
async function holdsWithin(
  check: () => Promise<boolean>,
  ms: number,
): Promise<boolean> {
  const giveUpAt = Date.now() + ms
  while (Date.now() < giveUpAt) {
    if (await check()) return true
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  return false
}

/** Waits until nothing went over the link for a while (or gives up). */
async function linkQuiet(): Promise<void> {
  const giveUpAt = Date.now() + SETTLE_TIMEOUT_MS
  while (Date.now() - lastLinkActivity() < QUIET_MS && Date.now() < giveUpAt) {
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
}

/** The page's marks, as epoch ms, once it marked its content. */
async function marksOf(page: Page) {
  const handle = await page.waitForFunction(
    () => {
      const at = (name: string) => {
        const entry = performance.getEntriesByName(name)[0]
        return entry ? performance.timeOrigin + entry.startTime : null
      }
      const content = at('church-hub:content')
      const steps = performance
        .getEntriesByType('mark')
        .filter((entry) => entry.name.startsWith('church-hub:'))
        .map((entry) => [
          entry.name.slice('church-hub:'.length),
          performance.timeOrigin + entry.startTime,
        ])
      return (
        content !== null && {
          fcp: at('first-contentful-paint'),
          shell: at('church-hub:shell-painted'),
          content,
          steps: Object.fromEntries(steps) as Record<string, number>,
        }
      )
    },
    null,
    { timeout: CONTENT_TIMEOUT_MS, polling: 100 },
  )
  const marks = await handle.jsonValue()
  if (!marks) throw new Error('No content mark')
  return marks
}

/** Opens `url` on the slow link; what it took until its content showed. */
async function measure(
  page: Page,
  url: string,
  scenario: string,
  run: Run,
): Promise<void> {
  const from = network.requests.length
  network.slow = true
  const navigatedAt = Date.now()
  let marks: Awaited<ReturnType<typeof marksOf>>
  try {
    await page.goto(url, { waitUntil: 'commit', timeout: CONTENT_TIMEOUT_MS })
    marks = await marksOf(page)
  } finally {
    network.slow = false
  }
  const sent = network.requests.slice(from)
  const before = sent.filter((request) => request.startedAt <= marks.content)
  // Every byte the link delivered meanwhile, an HTTP/2 connection opened
  // before (and reused) included.
  const bytes = network.requests
    .flatMap((request) => request.delivered)
    .filter((chunk) => chunk.at >= navigatedAt && chunk.at <= marks.content)
    .reduce((sum, chunk) => sum + chunk.bytes, 0)
  const pageFiles = await page.evaluate(
    (content) =>
      performance
        .getEntriesByType('resource')
        .filter((entry) => performance.timeOrigin + entry.startTime <= content)
        .length,
    marks.content,
  )
  const since = (at: number | null) => (at === null ? null : at - navigatedAt)
  visits.push({
    scenario,
    run,
    htmlLoadingMs: since(marks.fcp),
    shellPaintedMs: since(marks.shell),
    contentMs: marks.content - navigatedAt,
    kBBeforeContent: Math.round(bytes / 1024),
    requestsBeforeContent: before.length,
    pageFilesBeforeContent: pageFiles,
    heavyBeforeContent: before
      .filter((request) => HEAVY.test(request.url))
      .map((request) => nameOf(request.url)),
    steps: Object.fromEntries(
      Object.entries(marks.steps).map(([step, at]) => [step, at - navigatedAt]),
    ),
  })
}

/** Empties the HTTP cache: a cold start after a setup that filled it. */
async function clearHttpCache(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.clearBrowserCache')
  await cdp.detach()
}

/** Waits until the service worker is active, its precache done. */
async function serviceWorkerReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}

/** A device of the church: joined, its app up (`library`: synced in too). */
async function joinedPage(
  context: BrowserContext,
  library = false,
): Promise<Page> {
  const page = await context.newPage()
  await page.goto(served(joinUrl))
  await waitForApp(page)
  if (library) await waitForLibrary(page)
  return page
}

/**
 * One scenario: cold, then warm (a second visit). `setUp` gets the phone
 * where the page opens (joined, when it needs to be); `firstVisit`: the
 * warm run's first visit, a visitor's first, is measured too.
 */
async function scenario(
  browser: Browser,
  name: string,
  url: () => string,
  setUp: (context: BrowserContext) => Promise<Page>,
  firstVisit = false,
) {
  const cold = await phone(browser, 'cold')
  const coldPage = await setUp(cold)
  await linkQuiet()
  await clearHttpCache(cold, coldPage)
  await measure(coldPage, served(url()), name, 'cold')
  await cold.close()

  const warm = await phone(browser, 'warm')
  const warmPage = await setUp(warm)
  if (firstVisit) await measure(warmPage, served(url()), name, 'first')
  else await warmPage.goto(served(url()))
  await marksOf(warmPage)
  await serviceWorkerReady(warmPage)
  await linkQuiet()
  await measure(warmPage, served(url()), name, 'warm')
  await warm.close()
}

const seconds = (ms: number | null) =>
  (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`).padStart(8)

function table(): string {
  const header = `${'scenario'.padEnd(34)}${'run'.padEnd(6)}${'loading'.padStart(8)}${'shell'.padStart(8)}${'content'.padStart(8)}${'KB'.padStart(7)}${'req'.padStart(5)}${'files'.padStart(6)}  heavy before content`
  const rows = visits.map(
    (visit) =>
      `${visit.scenario.padEnd(34)}${visit.run.padEnd(6)}${seconds(visit.htmlLoadingMs)}${seconds(visit.shellPaintedMs)}${seconds(visit.contentMs)}${String(visit.kBBeforeContent).padStart(7)}${String(visit.requestsBeforeContent).padStart(5)}${String(visit.pageFilesBeforeContent).padStart(6)}  ${visit.heavyBeforeContent.join(', ') || '–'}`,
  )
  return [header, ...rows].join('\n')
}

test.describe
  .serial('The web app’s pages on slow 4G (a measurement)', () => {
    test.setTimeout(1_800_000)

    test.beforeAll(async ({ request }) => {
      // The public app's build, and the PC's first upload of its library.
      test.setTimeout(900_000)
      s3.signedWritesOnly = true
      await s3.start()
      publicApp.gzip = true
      publicApp.tls = HTTP2
      await publicApp.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: [publicApp.url, publicApp.secureUrl]
          .filter(Boolean)
          .join(','),
        SYNC_COMPACT_AFTER: '100000',
      })
      stopRelay = await relayToService(service.url, {
        hostGone: () => pcGone,
      })
      await network.start()

      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      await setRemoteAccess(request, true)
      const song = await request.post('/api/songs', {
        data: {
          title: `E2E Boot ${Date.now()}`,
          author: 'E2E Author',
          keyLine: 'G',
          slides: [
            {
              content: '<p>Glory to God</p><p>in the highest</p>',
              sortOrder: 0,
              label: 'V1',
              chords: [{ wordIndex: 0, chord: 'G' }],
            },
          ],
        },
      })
      expect(song.status()).toBe(201)
      songId = (await song.json()).data.id
      const shared = await request.post(`/api/song-links/${songId}`)
      expect(shared.ok()).toBe(true)
      songLink = (await shared.json()).data.url
      const user = await request.post('/api/users', {
        data: { name: `E2E Boot ${Date.now()}`, permissions: ['songs.view'] },
      })
      userId = (await user.json()).data.user.id
      const device = await request.post('/api/sync/cloud/devices', {
        data: { userId, name: 'E2E boot phone' },
      })
      expect(device.status()).toBe(201)
      joinUrl = (await device.json()).data.joinUrl
      await publishAll(request)
    })

    test.afterAll(async ({ request }) => {
      test.setTimeout(120_000)
      pcGone = false
      const protocol = HTTP2 ? 'HTTP/2' : 'HTTP/1.1'
      process.stdout.write(
        `\nWeb app boot (slow 4G, ${protocol})\n${table()}\n`,
      )
      const json = test
        .info()
        .outputPath(HTTP2 ? 'web-app-boot-http2.json' : 'web-app-boot.json')
      writeFileSync(json, JSON.stringify(visits, null, 2))
      process.stdout.write(`Written to ${json}\n`)
      try {
        await setRemoteAccess(request, false)
        if (songId) await request.delete(`/api/songs/${songId}`)
        if (userId) await request.delete(`/api/users/${userId}`)
        await request.delete('/api/sync/cloud')
      } finally {
        await publicApp.stop()
        stopRelay()
        await network.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a guest’s first visit', async ({ browser }) => {
      await scenario(
        browser,
        'guest',
        () => `${publicApp.url}/present`,
        (context) => context.newPage(),
        true,
      )
    })

    test('a song’s link, anonymous', async ({ browser }) => {
      await scenario(
        browser,
        'song link, anonymous',
        () => songLink,
        (context) => context.newPage(),
        true,
      )
    })

    test('a song’s link on a device of its church', async ({ browser }) => {
      await scenario(
        browser,
        'song link, joined device',
        () => songLink,
        (context) => joinedPage(context),
      )
    })

    test('a church member, the PC reachable', async ({ browser }) => {
      let home = ''
      await scenario(
        browser,
        'member, PC reachable',
        () => home,
        async (context) => {
          const page = await joinedPage(context)
          home = page.url().split('#')[0] as string
          return page
        },
      )
    })

    test('a church member, on the browser’s own server', async ({
      browser,
      request,
    }) => {
      await setRemoteAccess(request, false)
      let home = ''
      await scenario(
        browser,
        'member, browser server',
        () => home,
        async (context) => {
          const page = await joinedPage(context, true)
          home = page.url().split('#')[0] as string
          return page
        },
      )
    })

    test('a church member, the PC gone without closing its room', async ({
      browser,
      request,
    }) => {
      await setRemoteAccess(request, true)
      await expect
        .poll(() => pcRoomOpen(request), { timeout: 60_000 })
        .toBe(true)
      // Off the internet (or switched off): its room stays registered.
      pcGone = true
      const seenGone = await holdsWithin(
        async () => !(await pcRoomOpen(request)),
        PC_GONE_WAIT_MS,
      )
      process.stdout.write(
        `The relay ${seenGone ? 'stopped seeing' : 'still sees'} the gone PC\n`,
      )
      let home = ''
      try {
        await scenario(
          browser,
          'member, PC gone',
          () => home,
          async (context) => {
            const page = await joinedPage(context, true)
            home = page.url().split('#')[0] as string
            return page
          },
        )
      } finally {
        pcGone = false
        await setRemoteAccess(request, false)
      }
    })
  })
