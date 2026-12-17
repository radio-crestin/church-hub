import {
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinTarget } from './helpers/join-target'
import { isLiveWrite, liveSnapshot } from './helpers/live-routes'
import { liveView, seenAt, slidesShown } from './helpers/live-view'
import { connectedTo, meshProbe } from './helpers/mesh-probe'
import { mintDevice } from './helpers/mint-device'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'
import type { LiveMesh } from '../../server/src/service/live-mesh/createLiveMesh'
import type { MeshPeer } from '../../server/src/service/live-mesh/types'
import type { LiveState } from '../../server/src/service/live-sync/types'

/**
 * The church PC's hold on the live state (its lease, T-3044) as the
 * browsers see it: the backend announces when the PC takes it and when it
 * ends, never its renewals every 10 s. A browser running the church's
 * server (the PC out of reach) leaves the slides to the PC for as long as
 * the PC holds it, long past the 60 s a lease lasts unrenewed: it keeps its
 * refused slides off the mesh, and shows no other browser's. Once the PC
 * goes, the browsers lead again, over the mesh too.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// (werift, the spec's probe) can't resolve (pc-over-webrtc.spec.ts).
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()

/** How long a lease the PC no longer renews lasts (the backend's). */
const LEASE_TTL_MS = 60_000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** `state`, on another slide of its song. */
function onSlide(state: LiveState, slide: number): LiveState {
  const moved = structuredClone(state)
  ;(
    moved.temporaryContent?.data as { currentSlideIndex: number }
  ).currentSlideIndex = slide
  return moved
}

test.describe
  .serial('The church PC’s lease, as the browsers see it', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const songTitle = `E2E Lease Song ${stamp}`
    const slides = ['First verse', 'Second verse', 'Third verse', 'Chorus']
    const links = { a: '', b: '', probe: '' }
    const pages = {} as Record<'a' | 'b', Page>
    const contexts = {} as Record<'a' | 'b', BrowserContext>
    let probe: LiveMesh
    /** The song's id on the PC. */
    let pcSongId = 0
    /** When both browsers had heard the PC's lease (their stream's hello). */
    let heardLeaseAt = 0

    /** Live states the probe hears over the mesh from browsers (not the PC). */
    function browserStatesHeard() {
      const heard: string[] = []
      const stop = probe.onMessage((message, from: MeshPeer) => {
        if (message.type === 'live' && !from.isServer) heard.push(message.id)
      })
      return { heard, stop }
    }

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      test.setTimeout(120_000)
      try {
        await probe?.stop()
        for (const context of Object.values(contexts)) await context.close()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC joins the cloud and holds the live state', async ({
      request,
    }) => {
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_BACKEND_URL: service.url,
        CHURCH_HUB_SIGNALING_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
      })
      const api = await pc.adminRequest()
      const song = await api.post('/api/songs', {
        data: {
          title: songTitle,
          slides: slides.map((text, sortOrder) => ({
            content: `<p>${text}</p>`,
            sortOrder,
          })),
        },
      })
      expect(song.ok()).toBe(true)
      pcSongId = (await song.json()).data.id
      expect(
        (
          await api.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)

      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const admin = users.find((user) => user.isSuperAdmin)?.id as number
      links.a = await mintDevice(api, admin, 'E2E browser A')
      links.b = await mintDevice(api, admin, 'E2E browser B')
      links.probe = await mintDevice(api, admin, 'E2E mesh probe')
      await expect
        .poll(
          async () => {
            await api.post('/api/sync/now')
            return (await (await api.get('/api/sync/status')).json()).data
              .pendingCount
          },
          { timeout: 120_000, intervals: [500, 1000, 2000] },
        )
        .toBe(0)

      await api.dispose()
      // It takes the live state within 15 s of joining the cloud.
      await expect
        .poll(
          async () =>
            (await liveSnapshot(request, service.url, links.probe)).lease,
          { timeout: 60_000 },
        )
        .not.toBeNull()
    })

    test('the browsers run the church themselves and follow the PC', async ({
      browser,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      for (const key of ['a', 'b'] as const) {
        contexts[key] = await browser.newContext({ ...devices['Pixel 7'] })
        pages[key] = await contexts[key].newPage()
        await pages[key].goto(links[key])
      }
      for (const page of Object.values(pages)) await waitForApp(page)
      // Their streams' hellos, right as they started: the PC's lease.
      heardLeaseAt = Date.now()
      for (const page of Object.values(pages)) await waitForLibrary(page)
      // Remote access is off: each runs its own server (no music there).
      for (const page of Object.values(pages)) {
        expect((await pageApi(page, 'GET', '/api/music/folders')).status).toBe(
          503,
        )
      }
      // The PC presents the song's first slide: B follows it.
      const api = await pc.adminRequest()
      expect(
        (
          await api.post('/api/presentation/temporary-song', {
            data: { songId: pcSongId, slideIndex: 0 },
          })
        ).ok(),
      ).toBe(true)
      await api.dispose()
      await expect
        .poll(() => liveView(pages.b), { timeout: 30_000 })
        .toEqual({ title: songTitle, slide: 0 })

      // The probe, an admin's device of the spec's own, joins the mesh: the
      // PC is its hub, and relays what the browsers send.
      probe = meshProbe(await joinTarget(service.url, links.probe))
      await connectedTo(probe, 1)
    })

    test('past the 60 s a lease lasts unrenewed, the browsers still leave the slides to the PC', async ({
      request,
    }) => {
      // The lease they heard of is stale by now: the PC renewed it since,
      // and the backend never says so.
      await sleep(Math.max(0, heardLeaseAt + LEASE_TTL_MS + 5000 - Date.now()))
      const { heard, stop } = browserStatesHeard()
      const snapshot = await liveSnapshot(request, service.url, links.probe)
      expect(snapshot.lease).not.toBeNull()
      const onB = slidesShown(pages.b, 5000)

      // Another browser's slide, over the mesh: B leaves it to the PC.
      probe.broadcast({
        type: 'live',
        id: `probe${stamp}`,
        state: onSlide(snapshot.state as LiveState, 2),
        prevSeq: snapshot.seq,
      })
      // A presents: the backend refuses it, and A keeps it off the mesh.
      const refused = contexts.a.waitForEvent('response', isLiveWrite)
      const presented = await pageApi(
        pages.a,
        'POST',
        '/api/presentation/temporary-song',
        { songId: await findSong(pages.a, songTitle), slideIndex: 3 },
      )
      expect(presented.status).toBe(200)
      expect((await refused).status()).toBe(409)

      expect(await onB).toEqual([0])
      stop()
      expect(heard).toEqual([])
    })

    test('once the PC goes, its lease ends and the browsers lead again, over the mesh too', async ({
      request,
    }) => {
      await pc.stop()
      await expect
        .poll(
          async () =>
            (await liveSnapshot(request, service.url, links.probe)).lease,
          { timeout: LEASE_TTL_MS + 30_000 },
        )
        .toBeNull()
      // Without the PC, a full mesh: the probe connects to both browsers.
      await connectedTo(probe, 2)

      // A presents: the backend takes it, A sends it over the mesh, and B
      // shows it.
      const { heard, stop } = browserStatesHeard()
      const onB = seenAt(pages.b, { title: songTitle, slide: 1 })
      const presented = await pageApi(
        pages.a,
        'POST',
        '/api/presentation/temporary-song',
        { songId: await findSong(pages.a, songTitle), slideIndex: 1 },
      )
      expect(presented.status).toBe(200)
      await onB
      await expect.poll(() => heard.length).toBeGreaterThan(0)
      stop()

      // Another browser's slide over the mesh alone: B shows it.
      const snapshot = await liveSnapshot(request, service.url, links.probe)
      const seen = seenAt(pages.b, { title: songTitle, slide: 2 })
      probe.broadcast({
        type: 'live',
        id: `probe-after${stamp}`,
        state: onSlide(snapshot.state as LiveState, 2),
        prevSeq: snapshot.seq,
      })
      await seen
    })
  })
