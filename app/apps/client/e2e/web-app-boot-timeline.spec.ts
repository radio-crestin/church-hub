import { expect, type Locator, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import {
  type Change,
  churchRole,
  churchUser,
  type RealisticChurch,
  seedRealisticChurch,
  songChangedElsewhere,
} from './helpers/realistic-church'
import { SlowNetwork } from './helpers/slow-network'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { findSong, pageApi } from './helpers/web-app'

/**
 * How long the web app takes to show its pages for a church the size of a
 * real one (~26,000 songs, a year of programs, the Bible) on a phone's slow
 * 4G (DevTools' profile, for the page and its workers alike): from the
 * church picked on the sign-in page to the first content of /present, then
 * /songs and a song, until the whole church is in, then the same pages
 * reloaded (the church kept in the browser), and what a start downloads:
 * the first, one with nothing changed, one after a song changed elsewhere
 * and a new snapshot. Prints a timeline and the app's own steps
 * (markStep); asserts nothing. Opt-in, it takes minutes:
 * E2E_BOOT_TIMELINE=1.
 */

test.skip(
  !process.env.E2E_BOOT_TIMELINE,
  'A measurement: run it with E2E_BOOT_TIMELINE=1',
)

const STORE_LATENCY_MS = 150
const MEMBER = { sub: 'google-timeline', email: 'timeline.member@example.com' }
const CHURCH = `E2E Timeline Church ${Date.now()}`
const MEMBER_PERMISSIONS = [
  'control_room.view',
  'songs.view',
  'songs.create',
  'programs.view',
  'bible.view',
]

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
const network = new SlowNetwork()
let church: RealisticChurch
let churchId = ''
let serverToken = ''
/** Each row's version in the church, as the service answered its writes. */
const versions = new Map<string, number>()

async function call(path: string, init: RequestInit & { token?: string }) {
  const response = await fetch(`${service.url}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.token && { Authorization: `Bearer ${init.token}` }),
    },
  })
  const body = await response.json()
  expect(response.ok, `${path}: ${JSON.stringify(body)}`).toBe(true)
  return body
}

const rows: string[] = []
function record(phase: string, ms: number) {
  rows.push(`${phase.padEnd(36)} ${(ms / 1000).toFixed(1).padStart(6)} s`)
}

const kB = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`

/** What a start downloaded since `since`: from the bucket, and in all. */
function recordDownload(
  phase: string,
  since: { reads: number; bytes: number; requests: number },
) {
  const reads = s3.reads.slice(since.reads)
  const bucket = reads.reduce((sum, read) => sum + read.bytes, 0)
  const files = reads.filter((read) => /\/(snap|log)\//.test(read.path))
  rows.push(
    `${phase.padEnd(36)} bucket ${kB(bucket)} (${files.length} library file(s), ${reads.length} read(s)), link ${kB(network.downloadedBytes - since.bytes)} in ${network.requestCount - since.requests} request(s)`,
  )
}

const downloadMark = () => ({
  reads: s3.reads.length,
  bytes: network.downloadedBytes,
  requests: network.requestCount,
})

/** Changes written as the church PC (its server token), versions kept. */
async function writeElsewhere(changes: Change[]) {
  const written = await call(`/sync/churches/${churchId}/changes`, {
    method: 'POST',
    token: serverToken,
    body: JSON.stringify({ changes }),
  })
  for (const { uuid, version } of written.versions) {
    versions.set(uuid, version)
  }
}

/** Ms until `target` shows, from `since`. */
async function until(target: Locator, since: number): Promise<number> {
  await target.first().waitFor({ state: 'visible', timeout: 600_000 })
  return Date.now() - since
}

/**
 * Ms until the page's own server holds the whole church, and the slowest
 * of the page's queries meanwhile (asked every 250 ms): how long a page
 * waits on its server while the library goes in.
 */
async function untilSynced(
  page: Page,
  since: number,
): Promise<{ ms: number; slowestQueryMs: number }> {
  let slowestQueryMs = 0
  await expect
    .poll(
      async () => {
        const asked = Date.now()
        const answer = await pageApi(page, 'GET', '/api/songs?limit=1')
        slowestQueryMs = Math.max(slowestQueryMs, Date.now() - asked)
        return (answer.json?.data as { total?: number } | undefined)?.total
      },
      { timeout: 1_500_000, intervals: [250] },
    )
    .toBeGreaterThanOrEqual(church.songCount)
  return { ms: Date.now() - since, slowestQueryMs }
}

/** True once head.json was read since the `from`th read. */
const headReadSince = (from: number) =>
  s3.reads.slice(from).some((read) => read.path.endsWith('/head.json'))

const presentContent = (page: Page) => page.getByTestId('control-room-panel')
const songsContent = (page: Page) => page.getByTestId('song-card')
/** The songs page shown: its songs, or saying they are on their way. */
const songsShown = (page: Page) =>
  songsContent(page).or(page.getByTestId('songs-library-loading'))
const songContent = (page: Page) => page.getByTestId('song-bookmark-toggle')

test.describe('The web app’s pages on slow 4G (a measurement)', () => {
  test.setTimeout(2_400_000)

  test.beforeAll(async () => {
    test.setTimeout(900_000)
    await s3.start()
    await google.start()
    await network.start()
    await service.start(s3.endpoint, {
      ...google.serviceEnv,
      ALLOWED_ORIGINS: publicApp.url,
      // A real church's bucket: a snapshot and a few segments after it.
      SYNC_COMPACT_AFTER: '25',
    })
    await publicApp.start()
    const registered = await call('/sync/churches', {
      method: 'POST',
      body: JSON.stringify({
        name: CHURCH,
        ownerTicket: mintOwnerTicket({ sub: 'owner', email: 'o@example.com' }),
      }),
    })
    churchId = registered.churchId
    serverToken = registered.serverToken
    // A member, as most phones are: a role of the church's own, made long
    // before (as a church's roles are).
    const aYearAgo = Math.floor(Date.now() / 1000) - 365 * 24 * 3600
    const singer = churchRole('Cântăreț', MEMBER_PERMISSIONS, {
      createdAt: aYearAgo,
      updatedAt: aYearAgo,
    })
    church = await seedRealisticChurch(
      (changes) => writeElsewhere(changes),
      [
        singer,
        churchUser('E2E Cântăreț', {
          email: MEMBER.email,
          roleUuid: singer.uuid,
        }),
      ],
    )
    s3.latencyMs = STORE_LATENCY_MS
  })

  test.afterAll(async () => {
    process.stdout.write(`\nWeb app timeline (slow 4G)\n${rows.join('\n')}\n`)
    test
      .info()
      .annotations.push({ type: 'timeline', description: rows.join('; ') })
    await publicApp.stop()
    await service.dispose()
    await network.stop()
    await google.stop()
    await s3.stop()
  })

  test('first visit, then reloads', async ({ browser }) => {
    google.account = MEMBER
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      proxy: { server: network.url },
    })
    // The app's own steps (markStep), with their time since the epoch.
    const marks = new Map<string, number>()
    await context.exposeBinding(
      '__mark',
      (_source, name: string, at: number) => {
        if (name.startsWith('church-hub:') && !marks.has(name)) {
          marks.set(name.slice('church-hub:'.length), at)
        }
      },
    )
    await context.addInitScript(() => {
      const report = (
        window as unknown as Record<string, (name: string, at: number) => void>
      ).__mark
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          void report(entry.name, performance.timeOrigin + entry.startTime)
        }
      }).observe({ type: 'mark', buffered: true })
    })
    const page = await context.newPage()
    await page.goto(`${publicApp.url}/login`)
    await page.getByTestId('web-sign-in').click()
    const pick = page
      .getByTestId('web-sign-in-church')
      .filter({ hasText: CHURCH })
    await pick.waitFor()

    network.slow = !process.env.E2E_BOOT_TIMELINE_FAST
    const coldStart = downloadMark()
    const picked = Date.now()
    await pick.click()
    record('cold: pick → /present', await until(presentContent(page), picked))
    for (const [mark, label] of [
      ['app-start', 'cold:   page loaded (app-start)'],
      ['server-ready', 'cold:   its server ready'],
      ['app-loaded', 'cold:   app code loaded'],
    ]) {
      const at = marks.get(mark)
      if (at) record(label, at - picked)
    }

    let since = Date.now()
    await page.getByTestId('sidebar-link-songs').click()
    record('cold: → /songs shown', await until(songsShown(page), since))
    const [listed, synced] = await Promise.all([
      until(songsContent(page), picked),
      untilSynced(page, picked),
    ])
    record('cold: pick → first song listed', listed)
    record('cold: pick → whole church in', synced.ms)
    record('cold:   slowest page query meanwhile', synced.slowestQueryMs)
    recordDownload('cold: downloaded until all in', coldStart)

    since = Date.now()
    await page.getByTestId('song-card-open').first().click()
    record('cold: → /songs/<id> content', await until(songContent(page), since))
    const songPath = new URL(page.url()).pathname

    for (const [name, path, content] of [
      ['warm: reload /present', '/present', presentContent],
      ['warm: reload /songs', '/songs', songsContent],
      ['warm: reload /songs/<id>', songPath, songContent],
    ] as const) {
      marks.clear()
      since = Date.now()
      await page.goto(`${publicApp.url}${path}`)
      record(name, await until(content(page), since))
      for (const mark of [
        'app-start',
        'session-opened',
        'server-ready',
        'app-loaded',
      ]) {
        const at = marks.get(mark)
        if (at) record(`warm:   ${mark}`, at - since)
      }
    }

    // A start with nothing changed: its sync asks head.json, nothing more.
    let start = downloadMark()
    await page.goto(`${publicApp.url}/songs`)
    await until(songsContent(page), Date.now())
    await expect
      .poll(() => headReadSince(start.reads), { timeout: 60_000 })
      .toBe(true)
    // Its sync done, whatever it went on to read.
    await s3.settled(15_000)
    recordDownload('warm: nothing changed', start)

    // One song changed on the church PC, then a new snapshot (as the
    // church's 40th write since the last one would).
    const title = `E2E Changed elsewhere ${Date.now()}`
    await page.goto('about:blank')
    await writeElsewhere([
      songChangedElsewhere(
        church.firstSong,
        versions.get(church.firstSong.uuid) ?? 0,
        title,
      ),
    ])
    await call(`/sync/churches/${churchId}/compact`, {
      method: 'POST',
      token: serverToken,
    })
    start = downloadMark()
    since = Date.now()
    await page.goto(`${publicApp.url}/songs`)
    await until(songsContent(page), since)
    await expect
      .poll(() => findSong(page, title), { timeout: 600_000 })
      .toBeTruthy()
    record('warm: one song changed → shown', Date.now() - since)
    await s3.settled(15_000)
    recordDownload('warm: one song changed', start)
    await context.close()
  })
})
