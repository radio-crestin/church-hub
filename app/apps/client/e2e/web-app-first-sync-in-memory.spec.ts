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
 * the church. What the page writes meanwhile is on storage before it is
 * answered: a language saved then a reload, or a song saved then the tab
 * closed, midway, are kept. A church the size of a real one, so its library
 * takes a while to go in.
 */

const MEMBER = { sub: 'google-in-memory', email: 'in.memory@example.com' }
const PERMISSIONS = [
  'control_room.view',
  'songs.view',
  'songs.create',
  'settings.view',
  'settings.edit_appearance',
]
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

/** Waits until more than `above` songs are in, but not all: the library going in. */
async function untilGoingIn(page: Page, above = 0): Promise<number> {
  let total = 0
  await expect
    .poll(
      async () => {
        total = await songTotal(page)
        return total > above && total < church.songCount
      },
      { timeout: LIBRARY_TEST_TIMEOUT_MS, intervals: [100] },
    )
    .toBe(true)
  return total
}

async function language(page: Page): Promise<unknown> {
  const answer = await pageApi(
    page,
    'GET',
    '/api/settings/app_settings/language',
  )
  return (answer.json?.data as { value?: unknown } | undefined)?.value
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

    test('what a phone saves while its first sync goes in is kept: a song, a language across a reload, a song across the tab closed', async ({
      browser,
    }) => {
      await test.step('a song saved while the library goes in is kept with it', async () => {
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
      await test.step('a language saved midway survives a reload; a song saved midway survives the tab closed', async () => {
        google.account = MEMBER
        const context = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        let page = await context.newPage()
        await page.goto(`${publicApp.url}/songs?signin`)

        // Saved while the library goes in, then the page reloads at once (as
        // the language switch does).
        await untilGoingIn(page)
        const saved = await pageApi(
          page,
          'POST',
          '/api/settings/app_settings',
          {
            key: 'language',
            value: 'ro',
          },
        )
        expect(saved.status, JSON.stringify(saved.json)).toBe(200)
        const before = await untilGoingIn(page)
        await page.reload()
        await waitForApp(page)
        expect(await language(page)).toBe('ro')

        // A song saved while it goes in again, then the tab closed at once.
        await untilGoingIn(page, before)
        const title = `E2E Saved Then Closed ${Date.now()}`
        const song = await pageApi(page, 'POST', '/api/songs', {
          title,
          slides: [
            { content: '<p>Saved, then the tab closed</p>', sortOrder: 0 },
          ],
        })
        expect(song.status, JSON.stringify(song.json)).toBe(201)
        await untilGoingIn(page)
        await page.close()
        page = await context.newPage()
        await page.goto(`${publicApp.url}/songs`)
        await waitForApp(page)
        await waitForLibrary(page)
        expect(await findSong(page, title)).toBeTruthy()
        expect(await language(page)).toBe('ro')
        await context.close()
      })
    })
  })
