import { type APIRequestContext, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * Access links through Church Hub Cloud, the default: each is a device of
 * the church on the sync service, joined with the web app's link, so it
 * works from anywhere. Deleting one revokes its device; one revoked
 * elsewhere (Settings › Phones) leaves the list.
 */

const s3 = new FakeS3()
const service = new SyncService()

interface AccessLink {
  id: string
  kind: 'cloud' | 'network'
  userId: number
  name: string
  url: string
}

interface CloudDevice {
  id: string
  name: string
  userId: number | null
  revokedAt: number | null
}

const tokenOf = (link: AccessLink) =>
  new URLSearchParams(new URL(link.url).hash.slice(1)).get('t') ?? ''

/** What a device token gets from the sync service: 200, or 401 once revoked. */
async function askPath(churchId: string, token: string) {
  const response = await fetch(
    `${service.url}/sync/churches/${churchId}/path`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return response.status
}

async function listLinks(request: APIRequestContext) {
  return (await (await request.get('/api/access-links')).json())
    .data as AccessLink[]
}

async function devices(request: APIRequestContext) {
  return (await (await request.get('/api/sync/cloud/devices')).json())
    .data as CloudDevice[]
}

test.describe
  .serial('Access links through Church Hub Cloud', () => {
    test.setTimeout(120_000)

    let churchId = ''
    let pathSecret = ''
    let userId = 0

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint)
      const user = await request.post('/api/users', {
        data: {
          name: `E2E Cloud Access ${Date.now()}`,
          permissions: ['songs.view'],
        },
      })
      userId = (await user.json()).data.user.id
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      const { data } = await connected.json()
      churchId = data.churchId
      pathSecret = data.readUrl.split(`${churchId}-`)[1]
      expect(pathSecret).toMatch(/^[\w-]{40,}$/)
    })

    test.afterAll(async ({ request }) => {
      await request.delete(`/api/users/${userId}`)
      await request.delete('/api/sync/cloud')
      await service.dispose()
      await s3.stop()
    })

    test('a cloud access link is a device of the user, copied again, revoked when deleted or when its device is revoked in Settings › Phones', async ({
      request,
    }) => {
      await test.step('a cloud link is a device of the user, its join link copied again, revoked when deleted', async () => {
        const made = await request.post('/api/access-links', {
          data: { userId, name: 'Ana’s phone' },
        })
        expect(made.status()).toBe(201)
        const link = (await made.json()).data as AccessLink
        expect(link).toMatchObject({
          kind: 'cloud',
          userId,
          name: 'Ana’s phone',
        })
        // At the church's address, though it has no name yet: whoever knew
        // its secret path would read all of it, whatever their rights.
        expect(new URL(link.url).pathname).toMatch(/^\/[a-z0-9-]+\/join$/)
        expect(link.url).not.toContain(pathSecret)
        expect(await askPath(churchId, tokenOf(link))).toBe(200)

        // The device is the user's, named for whom it is.
        const device = (await devices(request)).find(
          (one) => one.name === 'Ana’s phone' && one.revokedAt === null,
        )
        expect(device?.userId).toBe(userId)

        // Listed, with the same token to copy again.
        const listed = (await listLinks(request)).find(
          (one) => one.id === link.id,
        )
        expect(listed?.url).toBe(link.url)

        const deleted = await request.delete(`/api/access-links/${link.id}`)
        expect(deleted.ok()).toBe(true)
        await expect
          .poll(() => askPath(churchId, tokenOf(link)), { timeout: 60_000 })
          .toBe(401)
        expect(
          (await listLinks(request)).some((one) => one.id === link.id),
        ).toBe(false)
      })
      await test.step('a link whose device is revoked in Settings › Phones leaves the list', async () => {
        const made = await request.post('/api/access-links', {
          data: { userId, name: 'Revoked elsewhere' },
        })
        const link = (await made.json()).data as AccessLink
        const device = (await devices(request)).find(
          (one) => one.name === 'Revoked elsewhere' && one.revokedAt === null,
        )
        expect(device).toBeTruthy()
        const revoked = await request.delete(
          `/api/sync/cloud/devices/${device?.id}`,
        )
        expect(revoked.ok()).toBe(true)
        expect(
          (await listLinks(request)).some((one) => one.id === link.id),
        ).toBe(false)
      })
    })

    test('an upload’s address tells whoever may only edit the gallery nothing of the church’s secret path', async ({
      request,
    }) => {
      const asked = await request.post('/api/media/backgrounds/uploads', {
        data: { hash: 'a'.repeat(64), size: 10, type: 'image/png' },
      })
      expect(asked.status()).toBe(200)
      const answer = await asked.text()
      expect(answer).toContain('http')
      expect(answer).not.toContain(pathSecret)
    })
  })
