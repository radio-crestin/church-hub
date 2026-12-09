import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import {
  type APIRequestContext,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  type BackgroundMedia,
  JPEG_FIXTURE,
  label,
  MEDIA_API,
  message,
  PNG,
  uploadMedia,
  WEBM_FIXTURE,
} from './helpers/background-media'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SYNC_BUCKET, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * Every gallery upload is kept in the church's storage (its bucket) and
 * served from there, and the church PC keeps a copy of each to present
 * offline: a file uploaded on the PC reaches the web app; the web app,
 * with the PC off, uploads straight to the bucket, lists, presents and
 * deletes; files too large or not what they claim are refused with a
 * clear message; another church can neither write nor list; and the PC,
 * back on, copies down what the web app uploaded and presents it with
 * the bucket out of reach.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** The church PC: a server of its own, so the spec can turn it off. */
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
})

/** A file's limit in the church's storage here: the JPEG fits, the WebM doesn't. */
const MAX_FILE_BYTES = 8192

/** Two small PNGs the web app uploads (bytes after IEND keep them PNGs). */
const KEPT_PNG = Buffer.concat([PNG, Buffer.from('kept')])
const DELETED_PNG = Buffer.concat([PNG, Buffer.from('deleted')])
const sha256 = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex')

/** The church's media index in the bucket, as the service last wrote it. */
function mediaIndex(): {
  path: string
  media: Record<string, { hash: string; type: string }>
  deleted: Record<string, { hash: string }>
} | null {
  const put = [...s3.requests]
    .reverse()
    .find((line) => /^PUT .*\/media\/index\.json$/.test(line))
  const path = put?.slice('PUT '.length)
  const text = path && s3.text(path)
  if (!path || !text) return null
  const index = JSON.parse(text)
  return { path, media: index.media ?? {}, deleted: index.deleted ?? {} }
}

/** `/<bucket>/churches/<churchId>-<secret>`: where the church's objects are. */
function churchPath(): string {
  return mediaIndex()?.path.replace(/\/media\/index\.json$/, '') ?? ''
}

async function syncPcUntil(
  api: APIRequestContext,
  done: () => Promise<boolean> | boolean,
) {
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        return done()
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(true)
}

function galleryItem(page: Page, id: string) {
  return page.locator(`[data-testid="gallery-item"][data-media-id="${id}"]`)
}

async function openGallery(page: Page) {
  await page.goto(`${publicApp.url}/gallery`)
  await waitForApp(page)
  await expect(page.getByTestId('gallery-page')).toBeVisible({
    timeout: 30_000,
  })
}

/** Picks a file in the gallery's upload dialog. */
async function pick(
  page: Page,
  name: string,
  mimeType: string,
  buffer: Buffer,
) {
  await page
    .getByTestId('gallery-upload-input')
    .setInputFiles({ name, mimeType, buffer })
}

async function listOnPhone(page: Page): Promise<BackgroundMedia[]> {
  const listed = await pageApi(page, 'GET', MEDIA_API)
  return (listed.json?.data as BackgroundMedia[] | undefined) ?? []
}

test.describe
  .serial('Gallery uploads kept in the church’s storage', () => {
    test.setTimeout(300_000)

    let jpegId = ''
    let webmId = ''
    let keptId = ''
    let joinUrl = ''
    let phone: BrowserContext
    let page: Page

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      // Only the service's keys, or a URL it presigned, may write.
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
        SYNC_MEDIA_MAX_FILE_BYTES: String(MAX_FILE_BYTES),
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      try {
        await phone?.close()
        await pc.dispose()
      } finally {
        // Whatever failed, the ports are let go for the next spec.
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a file uploaded on the PC goes to the church’s storage; one too large stays on the PC', async () => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)

      jpegId = (
        await uploadMedia(
          api,
          readFileSync(JPEG_FIXTURE),
          'image/jpeg',
          'a.jpg',
        )
      ).id
      webmId = (
        await uploadMedia(
          api,
          readFileSync(WEBM_FIXTURE),
          'video/webm',
          'b.webm',
        )
      ).id
      const cloudState = async (id: string) =>
        (
          (await (await api.get(MEDIA_API)).json()).data as BackgroundMedia[]
        ).find((item) => item.id === id)?.cloud
      // Images go first, then videos: the WebM is refused for its size.
      await syncPcUntil(
        api,
        async () => (await cloudState(webmId)) === 'file_too_large',
      )
      expect(await cloudState(jpegId)).toBe('stored')
      const stored = `${churchPath()}/media/${sha256(readFileSync(JPEG_FIXTURE))}`
      expect(s3.contentType.get(stored)).toBe('image/jpeg')
      expect(s3.contentDisposition.get(stored)).toBe('attachment')
      expect(mediaIndex()?.media[webmId]).toBeUndefined()

      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const device = await api.post('/api/sync/cloud/devices', {
        data: { userId: users.find((u) => u.isSuperAdmin)?.id, name: 'Phone' },
      })
      expect(device.status()).toBe(201)
      joinUrl = (await device.json()).data.joinUrl
      await syncPcUntil(
        api,
        async () =>
          (await (await api.get('/api/sync/status')).json()).data
            .pendingCount === 0,
      )
      await api.dispose()
      await pc.stop()
    })

    test('with the PC off, the web app shows the PC’s upload from the bucket', async ({
      browser,
    }) => {
      phone = await browser.newContext({ ...devices['Pixel 7'] })
      page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      await openGallery(page)

      const item = galleryItem(page, jpegId)
      await expect(item).toBeVisible({ timeout: 60_000 })
      // The file only the PC keeps isn't in the church's gallery.
      await expect(galleryItem(page, webmId)).toHaveCount(0)
      const thumbnail = item.locator('img')
      await expect(thumbnail).toHaveAttribute(
        'src',
        new RegExp(`^${s3.endpoint}/${SYNC_BUCKET}/churches/`),
      )
      await expect
        .poll(() =>
          thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth),
        )
        .toBeGreaterThan(0)
    })

    test('with the PC off, the web app uploads to the bucket, presents and deletes', async () => {
      await pick(page, 'kept.png', 'image/png', KEPT_PNG)
      await expect
        .poll(async () => (await listOnPhone(page)).length, { timeout: 60_000 })
        .toBe(2)
      await pick(page, 'deleted.png', 'image/png', DELETED_PNG)
      await expect
        .poll(async () => (await listOnPhone(page)).length, { timeout: 60_000 })
        .toBe(3)

      const index = mediaIndex()
      const idOf = (bytes: Buffer) =>
        Object.keys(index?.media ?? {}).find(
          (id) => index?.media[id].hash === sha256(bytes),
        ) ?? ''
      keptId = idOf(KEPT_PNG)
      const deletedId = idOf(DELETED_PNG)
      expect(keptId).toMatch(/\.png$/)
      // Straight from the page to the bucket, signed for that one file.
      const object = `${churchPath()}/media/${sha256(KEPT_PNG)}`
      expect(s3.objects.get(object)?.equals(KEPT_PNG)).toBe(true)
      expect(s3.contentType.get(object)).toBe('image/png')
      await expect(galleryItem(page, keptId)).toBeVisible()

      const presented = await pageApi(
        page,
        'POST',
        '/api/presentation/temporary-image',
        { mediaId: keptId },
      )
      expect(presented.status, JSON.stringify(presented.json)).toBe(200)

      await galleryItem(page, deletedId)
        .getByTestId('gallery-item-delete')
        .click()
      const dialog = page.locator('dialog[open]')
      await expect(dialog.getByRole('heading')).toHaveText(
        label('gallery', 'delete.confirmTitle'),
      )
      await dialog.getByRole('button').last().click()
      await expect(galleryItem(page, deletedId)).toHaveCount(0, {
        timeout: 30_000,
      })
      expect(mediaIndex()?.deleted[deletedId]).toMatchObject({
        hash: sha256(DELETED_PNG),
      })
    })

    test('a file too large or not what it claims is refused with a clear message', async () => {
      await pick(page, 'loop.webm', 'video/webm', readFileSync(WEBM_FIXTURE))
      await expect(
        page.getByText(
          message('gallery', 'upload.errors.fileTooLargeForStorage', () => ({
            name: 'loop.webm',
            max: '8 KB',
          })),
        ),
      ).toBeVisible({ timeout: 30_000 })

      const notAnImage = Buffer.from('<html><script>alert(1)</script></html>')
      await pick(page, 'fake.jpg', 'image/jpeg', notAnImage)
      await expect(
        page.getByText(
          message('gallery', 'upload.errors.unsupportedType', () => ({
            name: 'fake.jpg',
          })),
        ),
      ).toBeVisible({ timeout: 30_000 })
      // Neither was kept.
      expect(
        s3.objects.has(`${churchPath()}/media/${sha256(notAnImage)}`),
      ).toBe(false)
      expect((await listOnPhone(page)).length).toBe(2)
    })

    test('another church can neither write to this church’s media nor list the bucket', async ({
      request,
    }) => {
      const churchId = churchPath().match(/churches\/([^/]+)-[^/-]+$/)?.[1]
      expect(churchId).toBeTruthy()
      const other = await request.post(`${service.url}/sync/churches`, {
        data: { name: 'Another church' },
      })
      expect(other.status()).toBe(201)
      const { serverToken } = await other.json()
      const write = await request.post(
        `${service.url}/sync/churches/${churchId}/media/items`,
        {
          headers: { Authorization: `Bearer ${serverToken}` },
          data: {
            hash: sha256(KEPT_PNG),
            size: KEPT_PNG.length,
            type: 'image/png',
          },
        },
      )
      expect(write.status()).toBe(401)
      const remove = await request.delete(
        `${service.url}/sync/churches/${churchId}/media/items/${keptId}`,
        { headers: { Authorization: `Bearer ${serverToken}` } },
      )
      expect(remove.status()).toBe(401)
      const listing = await request.get(
        `${s3.endpoint}/${SYNC_BUCKET}?list-type=2&prefix=churches/`,
      )
      expect(listing.status()).toBe(403)
      expect(mediaIndex()?.media[keptId]).toBeDefined()
    })

    test('the PC, back on, copies down the web app’s upload and presents it offline', async () => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      const fromPc = async () =>
        (await api.get(`${MEDIA_API}/${keptId}`, { maxRedirects: 0 })).status()
      await syncPcUntil(api, async () => (await fromPc()) === 200)
      const listed = (
        (await (await api.get(MEDIA_API)).json()).data as BackgroundMedia[]
      ).map((item) => item.id)
      expect(listed).toEqual(expect.arrayContaining([jpegId, webmId, keptId]))
      // Deleted from the web app: gone here too.
      expect(listed.filter((id) => id.endsWith('.png'))).toEqual([keptId])

      // The bucket out of reach: the PC's own copy still serves and shows.
      s3.statuses.set(`${churchPath()}/media/${sha256(KEPT_PNG)}`, 503)
      s3.statuses.set(`${churchPath()}/media/index.json`, 503)
      try {
        const file = await api.get(`${MEDIA_API}/${keptId}`, {
          maxRedirects: 0,
        })
        expect(file.status()).toBe(200)
        expect(Buffer.from(await file.body()).equals(KEPT_PNG)).toBe(true)
        expect(file.headers()['x-content-type-options']).toBe('nosniff')
        const shown = await api.post('/api/presentation/temporary-image', {
          data: { mediaId: keptId },
        })
        expect(shown.status()).toBe(200)
      } finally {
        s3.statuses.clear()
        await api.post('/api/presentation/stop')
        await api.dispose()
      }
    })
  })
