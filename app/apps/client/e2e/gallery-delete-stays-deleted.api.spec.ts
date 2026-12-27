import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  type BackgroundMedia,
  listMedia,
  MEDIA_API,
  PNG,
  uploadMedia,
} from './helpers/background-media'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * A gallery file deleted on the church PC stays deleted: the church's
 * media index is read through a CDN that keeps it a few seconds, and a
 * read just after the delete still lists the file. The PC neither copies
 * it back down nor lists it again while the index catches up.
 */

const s3 = new FakeS3()
const service = new SyncService()

const STAYS_DELETED_PNG = Buffer.concat([PNG, Buffer.from('stays deleted')])

async function cloudStateOf(
  request: APIRequestContext,
  id: string,
): Promise<BackgroundMedia['cloud'] | 'absent'> {
  const item = (await listMedia(request)).find((media) => media.id === id)
  return item?.cloud ?? 'absent'
}

test.describe
  .serial('A gallery file deleted on the PC', () => {
    test.setTimeout(120_000)

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint)
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
    })

    test.afterAll(async ({ request }) => {
      s3.edgeCache = null
      await request.delete('/api/sync/cloud')
      await service.dispose()
      await s3.stop()
    })

    test('is not copied back down nor listed again while the index catches up', async ({
      request,
    }) => {
      const media = await uploadMedia(
        request,
        STAYS_DELETED_PNG,
        'image/png',
        'stays-deleted.png',
      )
      await expect
        .poll(() => cloudStateOf(request, media.id), { timeout: 60_000 })
        .toBe('stored')

      // The edge keeps the index for 3 s, from a read with the file listed.
      s3.edgeCache = { match: /\/media\/index\.json$/, ms: 3_000 }
      expect(await cloudStateOf(request, media.id)).toBe('stored')
      await request.post('/api/sync/now')

      const deleted = await request.delete(`${MEDIA_API}/${media.id}`)
      expect(deleted.status()).toBe(200)

      // The media sync the delete starts, and the reads meanwhile, see the
      // old index for a while: the file must not come back at any point.
      const until = Date.now() + 4_000
      while (Date.now() < until) {
        expect(await cloudStateOf(request, media.id)).toBe('absent')
        expect((await request.get(`${MEDIA_API}/${media.id}`)).status()).toBe(
          404,
        )
        // Looked at again and again: a sync could bring it back at any moment.
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
      await request.post('/api/sync/now')
      expect(await cloudStateOf(request, media.id)).toBe('absent')
    })
  })
