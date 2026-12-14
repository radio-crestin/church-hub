import { gunzipSync } from 'node:zlib'
import { devices, expect, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import {
  churchRole,
  churchUser,
  type RealisticChurch,
  seedRealisticChurch,
} from './helpers/realistic-church'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import {
  findSong,
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * A phone's first sync writes a church's whole library in memory, then
 * saves the database to the browser's storage in one write (a commit per
 * slice on OPFS wrote its pages again and again: half the sync's time). A
 * song saved while the library goes in is kept with it: after a reload
 * the phone has both, never reads the library again, and the song reached
 * the church. A church the size of a real one, so its library takes a
 * while to go in.
 */

const MEMBER = { sub: 'google-in-memory', email: 'in.memory@example.com' }
const PERMISSIONS = ['control_room.view', 'songs.view', 'songs.create']
/** The church's whole library in the bucket: its snapshots. */
const SNAPSHOTS = /\/snap\//

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
let church: RealisticChurch
let churchId = ''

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

async function songTotal(page: Page): Promise<number> {
  const answer = await pageApi(page, 'GET', '/api/songs?limit=1')
  return (answer.json?.data as { total?: number } | undefined)?.total ?? 0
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

test.describe
  .serial('A phone’s first sync, written in memory', () => {
    test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)

    test.beforeAll(async () => {
      test.setTimeout(600_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '25',
      })
      await publicApp.start()
      const registered = await call('/sync/churches', {
        method: 'POST',
        body: JSON.stringify({
          name: `E2E In Memory Church ${Date.now()}`,
          ownerTicket: mintOwnerTicket({ sub: 'owner', email: 'o@x.com' }),
        }),
      })
      churchId = registered.churchId
      const singer = churchRole('Cântăreț', PERMISSIONS)
      church = await seedRealisticChurch(
        async (changes) => {
          await call(`/sync/churches/${churchId}/changes`, {
            method: 'POST',
            token: registered.serverToken,
            body: JSON.stringify({ changes }),
          })
        },
        [
          singer,
          churchUser('E2E Cântăreț', {
            email: MEMBER.email,
            roleUuid: singer.uuid,
          }),
        ],
      )
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a song saved while the library goes in is kept with it', async ({
      browser,
    }) => {
      google.account = MEMBER
      const context = await browser.newContext({
        ...devices['Pixel 7'],
        locale: 'en-US',
      })
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/songs?signin`)

      // Part of the library is in, not all of it: a song saved now.
      await expect
        .poll(
          async () => {
            const total = await songTotal(page)
            return total > 0 && total < church.songCount
          },
          { timeout: LIBRARY_TEST_TIMEOUT_MS, intervals: [100] },
        )
        .toBe(true)
      const title = `E2E Saved Midway ${Date.now()}`
      const saved = await pageApi(page, 'POST', '/api/songs', {
        title,
        slides: [{ content: '<p>Saved while it went in</p>', sortOrder: 0 }],
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(201)
      await waitForLibrary(page)
      expect(await songTotal(page)).toBe(church.songCount + 1)

      // Started again, the phone has both, from its storage.
      const readsBefore = s3.reads.length
      await page.reload()
      await waitForApp(page)
      expect(await songTotal(page)).toBe(church.songCount + 1)
      expect(await findSong(page, title)).toBeTruthy()
      await s3.settled(5_000)
      expect(
        s3.reads
          .slice(readsBefore)
          .filter((read) => SNAPSHOTS.test(read.path))
          .map((read) => read.path),
      ).toEqual([])

      // And the song reached the church.
      await expect
        .poll(() => sentToChurch(title), { timeout: 120_000 })
        .toBe(true)
      await context.close()
    })
  })
