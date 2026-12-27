import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import {
  type APIRequestContext,
  type Browser,
  expect,
  test,
} from '@playwright/test'

import { JPEG_FIXTURE, uploadMedia } from './helpers/background-media'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { relayToService } from './helpers/relay-to-service'
import { relayOnly } from './helpers/shared-screen-viewers'
import { SyncService } from './helpers/sync-service'
import { SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * A shared screen's viewer (/watch) loads the gallery files the screen
 * shows through the relay (`/shared-screens/<channel>/media/<hash>`): no
 * snapshot, response or page of the viewer names the church's path in its
 * bucket, the relay's answer is the viewer's alone (private, no-store), and
 * once the link is revoked the same file is refused.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** The church PC: a server of its own, on the test relay (never production's). */
const pc = new ExtraServer()
const JPEG = readFileSync(JPEG_FIXTURE)
const HASH = createHash('sha256').update(JPEG).digest('hex')

/** `churches/<churchId>-<secret>`, from the media index the PC published. */
function churchPath(): string {
  const put = s3.requests.find((line) =>
    /^PUT .*\/churches\/[^/]+\/media\/index\.json$/.test(line),
  )
  const path = put?.match(/(churches\/[^/]+)\/media\/index\.json$/)?.[1]
  expect(path).toBeTruthy()
  return path as string
}

/**
 * Whether the church's media index lists the file: what a shared screen's
 * snapshot reads (withCloudMedia). Its bytes in the bucket aren't enough:
 * the PC lists it only once the service has checked the upload.
 */
function listedInBucket(hash: string): boolean {
  const index = [...s3.objects].find(([key]) =>
    key.endsWith('/media/index.json'),
  )?.[1]
  const { media } = JSON.parse(index?.toString() ?? '{"media":{}}') as {
    media: Record<string, { hash: string }>
  }
  return Object.values(media).some((entry) => entry.hash === hash)
}

async function syncUntil(api: APIRequestContext, done: () => boolean) {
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

/** The first snapshot the relay sends a viewer of `channel`, as text. */
async function relayedSnapshot(channel: string): Promise<string> {
  const abort = new AbortController()
  const response = await fetch(
    `${SIGNALING_RELAY_URL}/shared-screens/${channel}/events`,
    { signal: abort.signal },
  )
  const reader = response.body?.getReader()
  let text = ''
  while (reader && !text.includes('event: snapshot')) {
    const read = await reader.read()
    if (read.done) break
    text += new TextDecoder().decode(read.value)
  }
  // The snapshot's data line, whole.
  while (reader && !/event: snapshot\ndata: .*\n/.test(text)) {
    const read = await reader.read()
    if (read.done) break
    text += new TextDecoder().decode(read.value)
  }
  abort.abort()
  return text
}

/** A viewer page, through the relay only (relayOnly), and what it was answered. */
async function openViewer(browser: Browser) {
  const context = await browser.newContext()
  await relayOnly(context)
  const viewer = await context.newPage()
  const answers: { url: string; text: string }[] = []
  viewer.on('response', async (response) => {
    const body = await response.text().catch(() => '')
    answers.push({
      url: response.url(),
      text: `${JSON.stringify(response.headers())} ${body}`,
    })
  })
  return { viewer, answers }
}

test.describe
  .serial('A shared screen’s gallery files go through the relay', () => {
    test.setTimeout(240_000)

    let stopRelay = () => {}
    let api: APIRequestContext

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      stopRelay = await relayToService(service.url)
      await publicApp.start()
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
        CHURCH_HUB_SIGNALING_URL: SIGNALING_RELAY_URL,
      })
      api = await pc.adminRequest()
    })

    test.afterAll(async () => {
      try {
        await api?.dispose()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        stopRelay()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a gallery background reaches a shared screen through the relay, never naming the church’s path, and is refused once revoked', async ({
      browser,
    }) => {
      expect(
        (
          await api.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)
      const image = await uploadMedia(api, JPEG, 'image/jpeg', 'still.jpg')
      const song = await api.post('/api/songs', {
        data: {
          title: `E2E Shared Media ${Date.now()}`,
          background: {
            type: 'image',
            imageUrl: image.url,
            color: '#000000',
            opacity: 1,
          },
          slides: [{ content: '<p>Amazing grace</p>', sortOrder: 0 }],
        },
      })
      const songId = (await song.json()).data.id
      // The PC publishes the media its synced data shows to the bucket.
      await syncUntil(api, () => listedInBucket(HASH))

      const shown = await api.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      expect(shown.ok()).toBe(true)
      const screens = (await (await api.get('/api/screens')).json()).data as {
        id: number
      }[]
      const shared = await api.post('/api/shared-screens', {
        data: {
          screenId: screens[0].id,
          expiresInHours: 1,
          followHidden: true,
        },
      })
      expect(shared.status()).toBe(201)
      const { id: shareId, url: watchUrl } = (await shared.json()).data as {
        id: string
        url: string
      }
      // A short link's channel (v2): its files go through the relay as v1's did.
      expect(watchUrl).toMatch(/\/watch#c=v2[\w-]{22}&r=/)

      // No snapshot or answer the viewer gets names the church's path.
      const channel = new URLSearchParams(watchUrl.split('#')[1]).get('c') ?? ''
      const secret = churchPath()
      const snapshot = await relayedSnapshot(channel)
      expect(snapshot).not.toContain(secret)
      expect(snapshot).not.toContain(s3.endpoint)
      expect(snapshot).toContain(
        `${SIGNALING_RELAY_URL}/shared-screens/${channel}/media/${HASH}`,
      )

      const { viewer, answers } = await openViewer(browser)
      const relayed = viewer.waitForResponse(
        (response) =>
          response.url().endsWith(`/media/${HASH}`) &&
          response.status() === 200,
        { timeout: 60_000 },
      )
      await viewer.goto(watchUrl)
      const file = await relayed
      const mediaUrl = file.url()
      expect(mediaUrl).toBe(
        `${SIGNALING_RELAY_URL}/shared-screens/${channel}/media/${HASH}`,
      )
      expect(file.headers()['cache-control']).toBe('private, no-store')
      // Every answer the page asked for is in by then.
      await viewer.waitForTimeout(1000)
      expect(answers.filter((answer) => answer.text.includes(secret))).toEqual(
        [],
      )
      expect(answers.some((answer) => answer.url.startsWith(s3.endpoint))).toBe(
        false,
      )
      expect(await viewer.content()).not.toContain(secret)
      await viewer.context().close()

      // Once the link is revoked, the same file is refused.
      expect((await api.delete(`/api/shared-screens/${shareId}`)).ok()).toBe(
        true,
      )
      await expect
        .poll(async () => (await fetch(mediaUrl)).status, { timeout: 30_000 })
        .toBe(410)
    })
  })
