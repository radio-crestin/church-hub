import { gunzipSync } from 'node:zlib'
import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import {
  type Change,
  churchRole,
  churchUser,
  seedRealisticChurch,
  songChangedElsewhere,
} from './helpers/realistic-church'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { findSong, pageApi } from './helpers/web-app'

/**
 * The web app shows a church's pages before its library arrives: picked on
 * the sign-in page, the church opens at once as the account's user, with
 * its role's permissions (the backend named them with the device), while
 * the snapshot downloads and applies behind the pages (held back here). The
 * pages say the songs are on their way, never "no songs"; once they arrive
 * the list fills in by itself. A song made meanwhile is kept and sent up,
 * and a reload mid-way opens at once and carries on with the first sync.
 * Started again later, the app reads only what changed since: nothing at
 * all when nothing did, one segment for one song changed elsewhere, even
 * after the church wrote a new snapshot.
 */

const SONGS = 200
const MEMBER = { sub: 'google-behind', email: 'behind.member@example.com' }
const CHURCH = `E2E Behind Church ${Date.now()}`
/** The bucket's snapshot and segments: the library, held back. */
const LIBRARY_FILES = /\/(snap|log)\//
const ROLE_PERMISSIONS = ['control_room.view', 'songs.view', 'songs.create']

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
let churchId = ''
let serverToken = ''
let firstSong: Change
/** Each row's version in the church, as the service answered its writes. */
const versions = new Map<string, number>()
/** One browser, kept across the tests: its church stays in its storage. */
let context: BrowserContext
let page: Page

/** The church's library in the bucket: its snapshots and segments. */
const isLibraryFile = (path: string) => LIBRARY_FILES.test(path)

/** The bucket's answers since `from`: those of library files. */
const libraryReads = (from: number) =>
  s3.reads.slice(from).filter((read) => isLibraryFile(read.path))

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

async function songTotal(page: Page): Promise<number | undefined> {
  const answer = await pageApi(page, 'GET', '/api/songs?limit=1')
  return (answer.json?.data as { total?: number } | undefined)?.total
}

/** Signed in on /login as the member, the church listed to pick. */
async function atChurchPicker(browser: Browser) {
  google.account = MEMBER
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
  })
  const page = await context.newPage()
  await page.goto(`${publicApp.url}/login`)
  await page.getByTestId('web-sign-in').click()
  const church = page
    .getByTestId('web-sign-in-church')
    .filter({ hasText: CHURCH })
  await church.waitFor()
  return { context, page, church }
}

test.describe
  .serial('The web app’s pages before its library arrives', () => {
    test.setTimeout(240_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
        // A snapshot, then a segment after it.
        SYNC_COMPACT_AFTER: '1',
      })
      await publicApp.start()
      const registered = await call('/sync/churches', {
        method: 'POST',
        body: JSON.stringify({
          name: CHURCH,
          ownerTicket: mintOwnerTicket({
            sub: 'owner',
            email: 'o@example.com',
          }),
        }),
      })
      churchId = registered.churchId
      serverToken = registered.serverToken
      const singer = churchRole('Cântăreț', ROLE_PERMISSIONS)
      const church = await seedRealisticChurch(
        (changes) => writeElsewhere(changes),
        [
          singer,
          churchUser('E2E Cântăreț', {
            email: MEMBER.email,
            roleUuid: singer.uuid,
          }),
        ],
        { songLimit: SONGS },
      )
      firstSong = church.firstSong
    })

    test.afterAll(async () => {
      await context?.close()
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('the church opens at once; its songs fill in once they arrive', async ({
      browser,
    }) => {
      const picker = await atChurchPicker(browser)
      ;({ context, page } = picker)
      const { church } = picker
      s3.holdBack = LIBRARY_FILES
      await church.click()

      // Open, signed in as the member with the role's permissions.
      await expect(page.getByTestId('control-room-panel')).toBeVisible({
        timeout: 60_000,
      })
      const me = await pageApi(page, 'GET', '/api/auth/me')
      const user = me.json?.data as { name: string; permissions: string[] }
      expect(user.name).toBe('E2E Cântăreț')
      expect(user.permissions).toEqual(expect.arrayContaining(ROLE_PERMISSIONS))
      expect(user.permissions).not.toContain('settings.edit')
      await expect(page.getByTestId('library-loading-indicator')).toBeVisible()

      // The songs page says they are on their way, never "no songs".
      await page.getByTestId('sidebar-link-songs').click()
      await expect(page.getByTestId('songs-library-loading')).toBeVisible()
      expect(await songTotal(page)).toBe(0)

      // A song made meanwhile.
      const made = await pageApi(page, 'POST', '/api/songs', {
        title: 'E2E Cântare de dinainte',
        slides: [{ content: '<p>Aleluia</p>', sortOrder: 0 }],
      })
      expect(made.status).toBe(201)

      // A reload mid-way opens at once, and the first sync carries on.
      await page.reload()
      await expect(page.getByTestId('song-card')).toHaveCount(1, {
        timeout: 60_000,
      })
      await expect(page.getByTestId('songs-library-loading-more')).toBeVisible()
      expect(s3.requests.some((request) => LIBRARY_FILES.test(request))).toBe(
        true,
      )

      s3.release()
      await expect(page.getByTestId('song-card').first()).toBeVisible({
        timeout: 60_000,
      })
      await expect
        .poll(() => songTotal(page), { timeout: 60_000 })
        .toBe(SONGS + 1)
      await expect(page.getByTestId('songs-library-loading-more')).toBeHidden()
      await expect(page.getByTestId('library-loading-indicator')).toBeHidden({
        timeout: 120_000,
      })

      // The song made before the library arrived reached the church.
      await expect
        .poll(() => sentToChurch('E2E Cântare de dinainte'), {
          timeout: 60_000,
        })
        .toBe(true)
    })

    test('a start reads only what changed since the last one', async () => {
      // Nothing changed: the head answers "not modified", nothing else is read.
      let from = s3.reads.length
      await startAgain()
      await expect
        .poll(() => headRead(from), { timeout: 60_000 })
        .toEqual({ status: 304, bytes: 0 })
      // Its sync done (a change it sent, refused, read the whole library).
      await s3.settled(5_000)
      expect(libraryReads(from)).toEqual([])

      // A song changed on the church PC, then a new snapshot written.
      const title = `E2E Changed elsewhere ${Date.now()}`
      await page.goto('about:blank')
      await writeElsewhere([
        songChangedElsewhere(
          firstSong,
          versions.get(firstSong.uuid) ?? 0,
          title,
        ),
      ])
      from = s3.reads.length
      await startAgain()
      await expect
        .poll(() => findSong(page, title), { timeout: 60_000 })
        .toBeTruthy()
      await s3.settled(5_000)
      // That one change, read from its segment: never the whole library.
      expect(libraryReads(from)).toEqual([
        {
          path: expect.stringContaining('/log/'),
          status: 200,
          bytes: expect.any(Number),
        },
      ])
    })
  })

/** The app started again on its songs page (its church kept here). */
async function startAgain() {
  await page.goto(`${publicApp.url}/songs`)
  await expect(page.getByTestId('song-card').first()).toBeVisible({
    timeout: 60_000,
  })
}

/** The head.json read since `from`, once the app's sync has read it. */
function headRead(from: number) {
  const read = s3.reads
    .slice(from)
    .find((candidate) => candidate.path.endsWith('/head.json'))
  return read && { status: read.status, bytes: read.bytes }
}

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

/** True once one of the church's segments in the bucket carries `text`. */
function sentToChurch(text: string): boolean {
  return [...s3.objects].some(
    ([path, body]) =>
      path.includes(churchId) &&
      path.includes('/log/') &&
      gunzipSync(body).toString('utf8').includes(text),
  )
}
