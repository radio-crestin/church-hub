import { gunzipSync } from 'node:zlib'
import { expect, type Page, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import {
  churchRole,
  churchUser,
  seedRealisticChurch,
} from './helpers/realistic-church'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForLibrary } from './helpers/web-app'

/**
 * An admin's phone reopened before its first sync finished (a reload, the
 * tab closed, the phone killing it) opens its database again before the
 * church is read. Its start's seeds (the default roles, categories,
 * settings and admin) are none of the church's: they are never sent up,
 * and the church's own roles, categories and settings stay as they are,
 * in the bucket and on the phone.
 */

const ADMIN = { sub: 'google-reload-admin', email: 'reload.admin@example.com' }
const CHURCH = `E2E Reload Church ${Date.now()}`
/** The bucket's snapshot and segments: the library, held back. */
const LIBRARY_FILES = /\/(snap|log)\//
/** The church's own search synonyms: not the defaults a start seeds. */
const SYNONYMS = JSON.stringify({
  groups: [{ primary: 'e2e', synonyms: ['proba'], id: 'e2e-synonyms' }],
})
/** Rows a start's seeds create: never this phone's to send. */
const SEEDED_TYPES = ['role', 'user', 'song_category', 'setting']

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

/** The church's segments in the bucket. */
const segmentKeys = () =>
  [...s3.objects.keys()].filter(
    (key) => key.includes(churchId) && key.includes('/log/'),
  )

/** The row types a segment changed. */
function changedTypes(key: string): string[] {
  const body = s3.objects.get(key)
  if (!body) return []
  const segment = JSON.parse(gunzipSync(body).toString('utf8')) as {
    changes: { type: string }[]
  }
  return segment.changes.map((change) => change.type)
}

/** The church's own setting and role on the device `page` runs. */
async function expectChurchRows(page: Page) {
  const synonyms = await pageApi(
    page,
    'GET',
    '/api/settings/app_settings/search_synonyms',
  )
  expect((synonyms.json?.data as { value?: string } | undefined)?.value).toBe(
    SYNONYMS,
  )
  const roles = (await pageApi(page, 'GET', '/api/roles')).json?.data as {
    name: string
    permissions: string[]
  }[]
  expect(roles.find((role) => role.name === 'presenter')?.permissions).toEqual([
    'songs.view',
  ])
}

test.describe('An admin reopening the web app before its library arrives', () => {
  test.setTimeout(240_000)

  test.beforeAll(async () => {
    test.setTimeout(300_000)
    await s3.start()
    await google.start()
    await service.start(s3.endpoint, {
      ...google.serviceEnv,
      ALLOWED_ORIGINS: publicApp.url,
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
    const now = Math.floor(Date.now() / 1000)
    await seedRealisticChurch(
      (changes) =>
        call(`/sync/churches/${churchId}/changes`, {
          method: 'POST',
          token: registered.serverToken,
          body: JSON.stringify({ changes }),
        }),
      [
        churchUser('E2E Admin', { isSuperAdmin: 1, email: ADMIN.email }),
        // A template role the church changed: fewer permissions.
        churchRole('presenter', ['songs.view'], { isSystem: 1 }),
        {
          type: 'setting',
          uuid: 'search_synonyms',
          op: 'upsert',
          author: null,
          baseVersion: 0,
          data: {
            uuid: 'search_synonyms',
            value: SYNONYMS,
            createdAt: now,
            updatedAt: now,
          },
        },
      ],
      { songLimit: 30 },
    )
  })

  test.afterAll(async () => {
    await publicApp.stop()
    await service.dispose()
    await google.stop()
    await s3.stop()
  })

  test('its start’s seeds never reach the church', async ({ browser }) => {
    google.account = ADMIN
    const context = await browser.newContext({ locale: 'en-US' })
    const page = await context.newPage()
    await page.goto(`${publicApp.url}/login`)
    await page.getByTestId('web-sign-in').click()
    const pick = page
      .getByTestId('web-sign-in-church')
      .filter({ hasText: CHURCH })
    await pick.waitFor()
    const before = new Set(segmentKeys())

    s3.holdBack = LIBRARY_FILES
    await pick.click()
    await expect(page.getByTestId('control-room-panel')).toBeVisible({
      timeout: 60_000,
    })
    // Reopened while the first sync waits: its database opens again.
    await page.reload()
    await expect(page.getByTestId('control-room-panel')).toBeVisible({
      timeout: 60_000,
    })

    s3.release()
    await waitForLibrary(page)
    await pageApi(page, 'POST', '/api/sync/now')
    await s3.settled(5_000)

    // Nothing the seeds made went up.
    const sent = segmentKeys()
      .filter((key) => !before.has(key))
      .flatMap(changedTypes)
    expect(sent.filter((type) => SEEDED_TYPES.includes(type))).toEqual([])

    // The phone holds the church's own rows, not the defaults.
    await expectChurchRows(page)
    await context.close()

    // So does another device opening the church now.
    const other = await browser.newContext({ locale: 'en-US' })
    const second = await other.newPage()
    await second.goto(`${publicApp.url}/login`)
    await second.getByTestId('web-sign-in').click()
    await second
      .getByTestId('web-sign-in-church')
      .filter({ hasText: CHURCH })
      .click()
    await waitForLibrary(second)
    await expectChurchRows(second)
    await other.close()
  })
})
