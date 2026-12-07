import { expect, type Locator, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import {
  churchUser,
  type RealisticChurch,
  seedRealisticChurch,
} from './helpers/realistic-church'
import { SlowNetwork } from './helpers/slow-network'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi } from './helpers/web-app'

/**
 * How long the web app takes to show its pages for a church the size of a
 * real one (~26,000 songs, a year of programs, the Bible) on a phone's slow
 * 4G (DevTools' profile, for the page and its workers alike): from the
 * church picked on the sign-in page to the first content of /present, then
 * /songs and a song, until the whole church is in, then the same pages
 * reloaded (the church kept in the browser). Prints a timeline and the
 * app's own steps (markStep); asserts nothing. Opt-in, it takes minutes:
 * E2E_BOOT_TIMELINE=1.
 */

test.skip(
  !process.env.E2E_BOOT_TIMELINE,
  'A measurement: run it with E2E_BOOT_TIMELINE=1',
)

const STORE_LATENCY_MS = 150
const MEMBER = { sub: 'google-timeline', email: 'timeline.member@example.com' }
const CHURCH = `E2E Timeline Church ${Date.now()}`

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
const network = new SlowNetwork()
let church: RealisticChurch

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

const presentContent = (page: Page) => page.getByTestId('control-room-panel')
const songsContent = (page: Page) => page.getByTestId('song-card')
/** The songs page shown: its songs, or saying they are on their way. */
const songsShown = (page: Page) =>
  songsContent(page).or(page.getByTestId('songs-library-loading'))
const songContent = (page: Page) => page.getByTestId('song-edit')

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
    church = await seedRealisticChurch(
      (changes) =>
        call(`/sync/churches/${registered.churchId}/changes`, {
          method: 'POST',
          token: registered.serverToken,
          body: JSON.stringify({ changes }),
        }),
      [churchUser('E2E Pastor', { isSuperAdmin: 1, email: MEMBER.email })],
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
    await context.close()
  })
})
