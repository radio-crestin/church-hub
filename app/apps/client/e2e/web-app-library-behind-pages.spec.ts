import { randomUUID } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { type Browser, expect, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { churchUser, seedRealisticChurch } from './helpers/realistic-church'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi } from './helpers/web-app'

/**
 * The web app shows a church's pages before its library arrives: picked on
 * the sign-in page, the church opens at once as the account's user, with
 * its role's permissions (the backend named them with the device), while
 * the snapshot downloads and applies behind the pages (held back here). The
 * pages say the songs are on their way, never "no songs"; once they arrive
 * the list fills in by itself. A song made meanwhile is kept and sent up,
 * and a reload mid-way opens at once and carries on with the first sync.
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

const role = () => {
  const uuid = randomUUID()
  return {
    type: 'role',
    uuid,
    op: 'upsert' as const,
    author: null,
    baseVersion: 0 as const,
    data: {
      uuid,
      name: 'Cântăreț',
      isSystem: 0,
      permissions: ROLE_PERMISSIONS,
      createdAt: 1,
      updatedAt: 1,
    },
  }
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

test.describe('The web app’s pages before its library arrives', () => {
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
        ownerTicket: mintOwnerTicket({ sub: 'owner', email: 'o@example.com' }),
      }),
    })
    churchId = registered.churchId
    const singer = role()
    await seedRealisticChurch(
      (changes) =>
        call(`/sync/churches/${churchId}/changes`, {
          method: 'POST',
          token: registered.serverToken,
          body: JSON.stringify({ changes }),
        }),
      [
        singer,
        churchUser('E2E Cântăreț', {
          email: MEMBER.email,
          roleUuid: singer.uuid,
        }),
      ],
      { songLimit: SONGS },
    )
  })

  test.afterAll(async () => {
    await publicApp.stop()
    await service.dispose()
    await google.stop()
    await s3.stop()
  })

  test('the church opens at once; its songs fill in once they arrive', async ({
    browser,
  }) => {
    const { context, page, church } = await atChurchPicker(browser)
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
      .poll(() => sentToChurch('E2E Cântare de dinainte'), { timeout: 60_000 })
      .toBe(true)
    await context.close()
  })
})

/** True once one of the church's segments in the bucket carries `text`. */
function sentToChurch(text: string): boolean {
  return [...s3.objects].some(
    ([path, body]) =>
      path.includes(churchId) &&
      path.includes('/log/') &&
      gunzipSync(body).toString('utf8').includes(text),
  )
}
