import {
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinedDevice, joinTarget } from './helpers/join-target'
import { liveSnapshot } from './helpers/live-routes'
import { liveView, seenAt } from './helpers/live-view'
import { connectedTo, meshProbe } from './helpers/mesh-probe'
import { mintDevice } from './helpers/mint-device'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  pageApi,
  waitForApp,
  waitForChurchRead,
  waitForSong,
} from './helpers/web-app'
import type { LiveMesh } from '../../server/src/service/live-mesh/createLiveMesh'
import type { LiveState } from '../../server/src/service/live-sync/types'

/**
 * The church's live presentation state between its devices (T-3044): with
 * the church PC off, every browser runs the church's server itself; what
 * one presents reaches the others over WebRTC (the mesh) and through the
 * backend's /live routes, which keep it in the bucket, so a reload keeps
 * the slide. A browser without WebRTC follows through the backend; a
 * viewer's device can't change the slide, by its API, the backend or the
 * mesh. The PC, once on, holds the live state: it shows what the browsers
 * presented, and they move to it; once it goes, the browsers lead again.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// (werift, the spec's probes) can't resolve.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** The church PC: a server of its own, so the spec can turn it off and on. */
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_BACKEND_URL: service.url,
  CHURCH_HUB_SIGNALING_URL: service.url,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Moves the page's presentation one step. */
const navigate = (page: Page, direction: 'next' | 'prev') =>
  pageApi(page, 'POST', '/api/presentation/navigate-temporary', {
    direction,
    requestTimestamp: Date.now(),
  })

/** Only the PC serves music: a browser's own server answers 503. */
async function onThePc(page: Page): Promise<boolean> {
  return (await pageApi(page, 'GET', '/api/music/folders')).status === 200
}

/** `state`, on another slide of its song. */
function onSlide(state: LiveState, slide: number): LiveState {
  const moved = structuredClone(state)
  ;(
    moved.temporaryContent?.data as { currentSlideIndex: number }
  ).currentSlideIndex = slide
  return moved
}

/** Waits on `page` until its song `id` is titled `title`. */
function titleSeen(page: Page, id: number, title: string): Promise<void> {
  return page.evaluate(
    async ({ id, title }) => {
      const deadline = Date.now() + 30_000
      while (Date.now() < deadline) {
        const response = await fetch(
          `http://church-pc.invalid/api/songs/${id}`,
        ).catch(() => null)
        const data = response?.ok ? (await response.json()).data : null
        if (data?.title === title) return
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      throw new Error(`song ${id} never titled ${title}`)
    },
    { id, title },
  )
}

type Device = 'a' | 'b' | 'c' | 'viewer'

test.describe
  .serial('The live presentation state between the church’s devices', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const songTitle = `E2E Live Song ${stamp}`
    const slides = ['First verse', 'Second verse', 'Third verse', 'Chorus']
    const links = { a: '', b: '', c: '', viewer: '', rogue: '', probe: '' }
    const pages = {} as Record<Device, Page>
    const contexts = {} as Record<Device, BrowserContext>
    const probes: LiveMesh[] = []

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
        for (const probe of probes) await probe.stop()
        for (const context of Object.values(contexts)) await context.close()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC joins the cloud with remote access, mints the devices, then turns off', async () => {
      await pc.start(pcEnv())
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
      expect(
        (
          await api.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)
      expect(
        (await api.put('/api/remote-access', { data: { enabled: true } })).ok(),
      ).toBe(true)

      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const admin = users.find((user) => user.isSuperAdmin)?.id as number
      const viewer = await api.post('/api/users', {
        data: {
          name: `E2E Live Viewer ${stamp}`,
          permissions: ['songs.view', 'control_room.view'],
        },
      })
      expect(viewer.ok()).toBe(true)
      const viewerId = (await viewer.json()).data.user.id
      links.a = await mintDevice(api, admin, 'E2E browser A')
      links.b = await mintDevice(api, admin, 'E2E browser B')
      links.c = await mintDevice(api, admin, 'E2E browser C, no WebRTC')
      links.probe = await mintDevice(api, admin, 'E2E mesh probe')
      links.viewer = await mintDevice(api, viewerId, 'E2E viewer')
      // The viewer's other device: one mesh peer per device.
      links.rogue = await mintDevice(api, viewerId, 'E2E viewer, rogue')
      // The service names the PC's room to the devices: the links carry none.
      expect((await joinedDevice(service.url, links.a)).pc?.room).toBeTruthy()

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
      await pc.stop()
    })

    test('with the PC off, what A presents B and C show at once; B keeps it across a reload', async ({
      browser,
    }) => {
      for (const key of ['a', 'b', 'viewer', 'c'] as const) {
        const context = await browser.newContext({ ...devices['Pixel 7'] })
        contexts[key] = context
        if (key === 'c') {
          // A browser (or network) where WebRTC can't be used at all.
          await context.addInitScript(() => {
            window.RTCPeerConnection = function blocked() {
              throw new Error('WebRTC is blocked here')
            } as unknown as typeof RTCPeerConnection
          })
        }
        pages[key] = await context.newPage()
        await pages[key].goto(links[key])
      }
      for (const page of Object.values(pages)) {
        await waitForApp(page)
        expect(await onThePc(page)).toBe(false)
      }
      // The church's song arrives behind each open app (its first sync), at
      // the machine's pace: a busy one takes minutes over the library.
      const { a, b, c } = pages
      for (const page of [a, b, c]) await waitForSong(page, songTitle)
      const songId = await findSong(a, songTitle)

      // B gets it over the mesh, C (no WebRTC) through the backend.
      const shownOnBAndC = (slide: number) =>
        Promise.all(
          [b, c].map((page) => seenAt(page, { title: songTitle, slide })),
        )
      let shown = shownOnBAndC(0)
      await pageApi(a, 'POST', '/api/presentation/temporary-song', {
        songId,
        slideIndex: 0,
      })
      await shown
      for (const slide of [1, 2, 3]) {
        shown = shownOnBAndC(slide)
        expect((await navigate(a, 'next')).status).toBe(200)
        await shown
      }
      // The words on B's screens are A's, its ids B's own.
      const onB = (await pageApi(b, 'GET', '/api/presentation/state')).json
        ?.data as { temporaryContent: { data: { songId: number } } }
      expect(onB.temporaryContent.data.songId).toBe(
        await findSong(b, songTitle),
      )

      await b.reload()
      await waitForApp(b)
      expect(await liveView(b)).toEqual({ title: songTitle, slide: 3 })
    })

    test('a state sent over the mesh alone reaches B', async ({ request }) => {
      // An admin's device of the spec's own sees A, B and the viewer in the
      // mesh; never C.
      const probe = meshProbe(await joinTarget(service.url, links.probe))
      probes.push(probe)
      await connectedTo(probe, 3)
      expect(probe.connected()).toHaveLength(3)

      // It changes the slide over the mesh only, never to the backend.
      const snapshot = await liveSnapshot(request, service.url, links.probe)
      const seen = seenAt(pages.b, { title: songTitle, slide: 2 })
      probe.broadcast({
        type: 'live',
        id: `probe${stamp}`,
        state: onSlide(snapshot.state as LiveState, 2),
        prevSeq: snapshot.seq,
      })
      await seen
      // The backend never heard of it: C stays put, and once it is clear
      // the backend never took it, B and A show the backend's slide again.
      expect(await liveView(pages.c)).toEqual({ title: songTitle, slide: 3 })
      for (const page of [pages.b, pages.a]) {
        await expect
          .poll(() => liveView(page), { timeout: 10_000 })
          .toEqual({ title: songTitle, slide: 3 })
      }
    })

    test('a viewer follows, but can’t change the slide: not by its API, the backend or the mesh', async ({
      request,
    }) => {
      const { viewer } = pages
      await expect
        .poll(() => liveView(viewer))
        .toEqual({ title: songTitle, slide: 3 })
      const refused = await navigate(viewer, 'prev')
      expect(refused.status).toBe(403)

      // The backend refuses its token too.
      const { churchId, token } = await joinTarget(service.url, links.viewer)
      const direct = await request.put(
        `${service.url}/live/churches/${churchId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          data: { id: 'e2e-viewer-write', state: { v: 1 } },
        },
      )
      expect(direct.status()).toBe(403)

      // A viewer's device sending a live state over the mesh itself, as a
      // rogue page might: nobody shows it.
      const rogue = meshProbe(await joinTarget(service.url, links.rogue))
      probes.push(rogue)
      await connectedTo(rogue, 3)
      const snapshot = await liveSnapshot(request, service.url, links.probe)
      rogue.broadcast({
        type: 'live',
        id: `viewer${stamp}`,
        state: onSlide(snapshot.state as LiveState, 1),
        prevSeq: snapshot.seq + 100,
      })
      // Nothing may change: longer than an accepted state takes to show.
      await sleep(2000)
      for (const page of [pages.a, pages.b]) {
        expect(await liveView(page)).toEqual({ title: songTitle, slide: 3 })
      }
    })

    test('the PC comes on, keeps the slide, and the browsers move to it; once it goes, a browser presents again', async ({
      request,
    }) => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      await expect
        .poll(
          async () => {
            const state = (
              await (await api.get('/api/presentation/state')).json()
            ).data
            return [
              state.temporaryContent?.data.title,
              state.temporaryContent?.data.currentSlideIndex,
            ]
          },
          { timeout: 60_000 },
        )
        .toEqual([songTitle, 3])

      // The PC holds the live state: a browser's own write is refused…
      const { churchId, token } = await joinTarget(service.url, links.b)
      const direct = await request.put(
        `${service.url}/live/churches/${churchId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          data: {
            id: 'e2e-browser-write',
            state: {
              v: 1,
              isPresenting: false,
              isHidden: false,
              temporaryContent: null,
              slideHighlights: [],
              currentSongSlide: null,
              lastSongSlide: null,
              refs: {},
            },
          },
        },
      )
      expect(direct.status()).toBe(409)
      expect((await direct.json()).code).toBe('pc_live')

      // …and the browsers start again on the PC, on the same slide.
      for (const page of [pages.a, pages.b]) {
        await expect.poll(() => onThePc(page), { timeout: 120_000 }).toBe(true)
        await expect
          .poll(() => liveView(page))
          .toEqual({ title: songTitle, slide: 3 })
      }
      await test.step('the PC crashes and is back at once: its own slide is offered (T-406), never shown again by itself', async () => {
        const move = (direction: 'next' | 'prev') =>
          api.post('/api/presentation/navigate-temporary', {
            data: { direction, requestTimestamp: Date.now() },
          })
        const onBackend = async () => {
          const { state } = await liveSnapshot(request, service.url, links.b)
          const data = state?.temporaryContent?.data
          return data ? (data as { currentSlideIndex: number }) : null
        }
        await move('prev')
        await expect.poll(onBackend).toMatchObject({ currentSlideIndex: 2 })
        await pc.crash()
        await pc.start(pcEnv())
        // The PC has the live state again: its empty screens are the church's.
        await expect.poll(onBackend, { timeout: 60_000 }).toBeNull()
        const state = await api.get('/api/presentation/state')
        expect((await state.json()).data.temporaryContent).toBeNull()
        const offer = await api.get('/api/presentation/interrupted')
        expect((await offer.json()).data.content.data).toMatchObject({
          title: songTitle,
          currentSlideIndex: 2,
        })

        const resumed = await api.post('/api/presentation/interrupted/resume')
        expect(resumed.ok()).toBe(true)
        await move('next')
        for (const page of [pages.a, pages.b]) {
          await expect
            .poll(() => onThePc(page), { timeout: 120_000 })
            .toBe(true)
          await expect
            .poll(() => liveView(page))
            .toEqual({ title: songTitle, slide: 3 })
        }
      })
      await api.dispose()
      await test.step('the PC off again, a browser presents again', async () => {
        await pc.stop()
        const { a, b } = pages
        for (const page of [a, b]) {
          await expect
            .poll(() => onThePc(page), { timeout: 150_000 })
            .toBe(false)
          await waitForApp(page)
        }
        const seen = seenAt(b, { title: songTitle, slide: 2 })
        expect((await navigate(a, 'prev')).status).toBe(200)
        await seen
      })
    })

    test('a song edited on A shows on B (the mesh’s notice) and on C (the backend’s)', async () => {
      const { a, b, c } = pages
      // A device syncs one cycle at a time: its edit goes up, and a notice
      // is read, once its first read of the church's library has ended.
      for (const page of [a, b, c]) await waitForChurchRead(page)
      const ids = {
        a: (await findSong(a, songTitle)) as number,
        b: (await findSong(b, songTitle)) as number,
        c: (await findSong(c, songTitle)) as number,
      }
      const renamed = `${songTitle} (renamed)`
      const song = await pageApi(a, 'GET', `/api/songs/${ids.a}`)
      const onB = titleSeen(b, ids.b, renamed)
      const onC = titleSeen(c, ids.c, renamed)
      const saved = await pageApi(a, 'POST', '/api/songs', {
        ...(song.json?.data as object),
        id: ids.a,
        title: renamed,
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(200)
      await Promise.all([onB, onC])
    })
  })
