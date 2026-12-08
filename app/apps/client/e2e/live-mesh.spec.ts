import {
  type APIRequestContext,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinTarget } from './helpers/join-target'
import { connectedTo, meshProbe } from './helpers/mesh-probe'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'
import type { LiveMesh } from '../../server/src/service/live-mesh/createLiveMesh'
import type { LiveState } from '../../server/src/service/live-sync/types'

/**
 * The church's devices online connect over WebRTC (T-3044, the mesh): with
 * the church PC off, what one browser presents reaches the others peer to
 * peer, ahead of the backend; a song edited on one shows on the others
 * within a second or two (the write's notice over the mesh, its log
 * segment read at once). A browser without WebRTC still follows, through
 * the backend; a viewer's device can't change the slide over the mesh.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// (werift, the spec's probes) can't resolve (pc-over-webrtc.spec.ts).
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()

interface LiveView {
  title: string | null
  slide: number | null
}

/** What a page's server shows now. */
async function liveView(page: Page): Promise<LiveView> {
  const state = (await pageApi(page, 'GET', '/api/presentation/state')).json
    ?.data as {
    temporaryContent: {
      data: { title?: string; currentSlideIndex?: number }
    } | null
  } | null
  const content = state?.temporaryContent?.data
  return {
    title: content?.title ?? null,
    slide: content?.currentSlideIndex ?? null,
  }
}

/**
 * Waits on `page` (polling its own server from inside it) until it shows
 * `view`; resolves with the moment it did.
 */
function seenAt(page: Page, view: LiveView): Promise<number> {
  return page.evaluate(async ({ title, slide }) => {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      const response = await fetch(
        'http://church-pc.invalid/api/presentation/state',
      ).catch(() => null)
      const data = response?.ok ? (await response.json()).data : null
      const content = data?.temporaryContent?.data
      if (content?.title === title && content?.currentSlideIndex === slide) {
        return Date.now()
      }
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    throw new Error(`never showed ${title} #${slide}`)
  }, view)
}

/**
 * The slides `page` shows over `ms` (polling its own server from inside
 * it), each change once, in order.
 */
function slidesShown(page: Page, ms: number): Promise<number[]> {
  return page.evaluate(async (ms) => {
    const shown: number[] = []
    const until = Date.now() + ms
    while (Date.now() < until) {
      const response = await fetch(
        'http://church-pc.invalid/api/presentation/state',
      ).catch(() => null)
      const data = response?.ok ? (await response.json()).data : null
      const slide = data?.temporaryContent?.data?.currentSlideIndex
      if (typeof slide === 'number' && shown.at(-1) !== slide) shown.push(slide)
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    return shown
  }, ms)
}

/** Waits on `page` until its song `id` is titled `title`; when it was. */
function titleSeenAt(page: Page, id: number, title: string): Promise<number> {
  return page.evaluate(
    async ({ id, title }) => {
      const deadline = Date.now() + 30_000
      while (Date.now() < deadline) {
        const response = await fetch(
          `http://church-pc.invalid/api/songs/${id}`,
        ).catch(() => null)
        const data = response?.ok ? (await response.json()).data : null
        if (data?.title === title) return Date.now()
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      throw new Error(`song ${id} never titled ${title}`)
    },
    { id, title },
  )
}

async function mintDevice(
  api: APIRequestContext,
  userId: number,
  name: string,
) {
  const device = await api.post('/api/sync/cloud/devices', {
    data: { userId, name },
  })
  expect(device.status()).toBe(201)
  return (await device.json()).data.joinUrl as string
}

/** How much later the far backend hears A's live state (the slide test). */
const BACKEND_DELAY_MS = 150

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const average = (values: number[]) =>
  Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)

test.describe
  .serial('The church’s devices online, over WebRTC', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const songTitle = `E2E Mesh Song ${stamp}`
    const slides = ['First verse', 'Second verse', 'Third verse', 'Chorus']
    const links = { a: '', b: '', c: '', viewer: '', rogue: '', probe: '' }
    const pages = {} as Record<'a' | 'b' | 'c' | 'viewer', Page>
    const contexts = {} as Record<'a' | 'b' | 'c' | 'viewer', BrowserContext>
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

    test('the PC joins the cloud, mints the devices, then turns off', async () => {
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
      const viewer = await api.post('/api/users', {
        data: {
          name: `E2E Mesh Viewer ${stamp}`,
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

    test('the browsers open the church and connect to each other; one without WebRTC too, through the backend', async ({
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
      for (const page of Object.values(pages)) await waitForApp(page)
      // Measured once each holds the church: it arrives behind the open app.
      for (const page of Object.values(pages)) await waitForLibrary(page)

      // The probe, an admin's device of the spec's own, sees A, B and the
      // viewer in the mesh; never C.
      const probe = meshProbe(joinTarget(service.url, links.probe))
      probes.push(probe)
      await connectedTo(probe, 3)
      expect(probe.connected()).toHaveLength(3)
    })

    test('a slide A presents reaches B over the mesh, and C through the backend', async () => {
      const { a, b, c } = pages
      const songId = await findSong(a, songTitle)
      expect(songId).toBeTruthy()
      // The backend, far away: A's writes reach it 150 ms later. B, fed
      // over the mesh, doesn't wait for it; C, without WebRTC, does.
      const isLivePut = (url: URL) =>
        /^\/live\/churches\/[^/]+$/.test(url.pathname)
      await contexts.a.route(isLivePut, async (route) => {
        if (route.request().method() === 'PUT') await sleep(BACKEND_DELAY_MS)
        await route.continue()
      })
      const latencies = { mesh: [] as number[], backend: [] as number[] }
      const present = async (
        action: () => Promise<unknown>,
        view: LiveView,
      ) => {
        const onB = seenAt(b, view)
        const onC = seenAt(c, view)
        const start = Date.now()
        await action()
        latencies.mesh.push((await onB) - start)
        latencies.backend.push((await onC) - start)
      }
      await present(
        () =>
          pageApi(a, 'POST', '/api/presentation/temporary-song', {
            songId,
            slideIndex: 0,
          }),
        { title: songTitle, slide: 0 },
      )
      let shown = 0
      for (const slide of [1, 2, 3, 2, 1, 0]) {
        const direction = slide > shown ? 'next' : 'prev'
        shown = slide
        await present(
          () =>
            pageApi(a, 'POST', '/api/presentation/navigate-temporary', {
              direction,
              requestTimestamp: Date.now(),
            }),
          { title: songTitle, slide },
        )
      }
      // biome-ignore lint/suspicious/noConsole: the measured latencies, for the report
      console.log(
        `[live-mesh] slide A→B over the mesh (ms): ${latencies.mesh.join(', ')} (avg ${average(latencies.mesh)}); A→C through the backend: ${latencies.backend.join(', ')} (avg ${average(latencies.backend)})`,
      )
      await contexts.a.unroute(isLivePut)
      expect(Math.max(...latencies.mesh)).toBeLessThan(BACKEND_DELAY_MS)
      expect(Math.min(...latencies.backend)).toBeGreaterThanOrEqual(
        BACKEND_DELAY_MS,
      )
      expect(Math.max(...latencies.backend)).toBeLessThan(2000)
    })

    test('a live state sent over the mesh alone reaches B', async ({
      request,
    }) => {
      const [probe] = probes
      const { churchId, token } = joinTarget(service.url, links.probe)
      // What the church shows, as the backend has it: the probe changes
      // the slide and sends it over the mesh only, never to the backend.
      const snapshot = (await (
        await request.get(`${service.url}/live/churches/${churchId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).json()) as { seq: number; state: LiveState }
      const state = structuredClone(snapshot.state)
      const content = state.temporaryContent?.data as {
        currentSlideIndex: number
      }
      content.currentSlideIndex = 2
      const seen = seenAt(pages.b, { title: songTitle, slide: 2 })
      const start = Date.now()
      probe?.broadcast({
        type: 'live',
        id: `probe${stamp}`,
        state,
        prevSeq: snapshot.seq,
      })
      const latency = (await seen) - start
      // biome-ignore lint/suspicious/noConsole: the measured latency, for the report
      console.log(`[live-mesh] probe→B over the mesh alone: ${latency} ms`)
      expect(latency).toBeLessThan(1000)
      // The backend never heard of it: C, without WebRTC, stays put…
      expect(await liveView(pages.c)).toEqual({ title: songTitle, slide: 0 })
      // …and once it is clear the backend never took it, B and A show the
      // backend's slide again.
      for (const page of [pages.b, pages.a]) {
        await expect
          .poll(() => liveView(page), { timeout: 10_000 })
          .toEqual({ title: songTitle, slide: 0 })
      }
    })

    test('a state from the mesh is never followed by an older one from the backend', async ({
      request,
    }) => {
      const [probe] = probes
      const { churchId, token } = joinTarget(service.url, links.probe)
      const live = `${service.url}/live/churches/${churchId}`
      const headers = { Authorization: `Bearer ${token}` }
      const snapshot = (await (
        await request.get(live, { headers })
      ).json()) as {
        seq: number
        state: LiveState
      }
      const onSlide = (slide: number) => {
        const state = structuredClone(snapshot.state)
        ;(
          state.temporaryContent?.data as { currentSlideIndex: number }
        ).currentSlideIndex = slide
        return state
      }
      // The probe goes to slide 1, then 3: the mesh carries 3 at once, the
      // backend takes 1 and then 3, in order.
      const watching = slidesShown(pages.b, 3000)
      probe?.broadcast({
        type: 'live',
        id: `newer${stamp}`,
        state: onSlide(3),
        prevSeq: snapshot.seq,
      })
      await sleep(300)
      for (const [id, slide] of [
        [`older${stamp}`, 1],
        [`newer${stamp}`, 3],
      ] as const) {
        const put = await request.put(live, {
          headers,
          data: { id, state: onSlide(slide) },
        })
        expect(put.status()).toBe(200)
      }
      const shown = await watching
      expect(shown.slice(shown.indexOf(3))).toEqual([3])
      expect(await liveView(pages.b)).toEqual({ title: songTitle, slide: 3 })
    })

    test('a newer state from the backend is shown at once over one from the mesh', async ({
      request,
    }) => {
      const [probe] = probes
      const { churchId, token } = joinTarget(service.url, links.probe)
      const live = `${service.url}/live/churches/${churchId}`
      const headers = { Authorization: `Bearer ${token}` }
      const snapshot = (await (
        await request.get(live, { headers })
      ).json()) as {
        seq: number
        state: LiveState
      }
      const onSlide = (slide: number) => {
        const state = structuredClone(snapshot.state)
        ;(
          state.temporaryContent?.data as { currentSlideIndex: number }
        ).currentSlideIndex = slide
        return state
      }
      // A state over the mesh the backend never takes…
      const meshShown = seenAt(pages.b, { title: songTitle, slide: 0 })
      probe?.broadcast({
        type: 'live',
        id: `meshonly${stamp}`,
        state: onSlide(0),
        prevSeq: snapshot.seq,
      })
      await meshShown
      // …holds back the one the backend may have had before it, never a
      // newer one.
      for (const [id, slide] of [
        [`before${stamp}`, 1],
        [`after${stamp}`, 2],
      ] as const) {
        const put = await request.put(live, {
          headers,
          data: { id, state: onSlide(slide) },
        })
        expect(put.status()).toBe(200)
      }
      const start = Date.now()
      const newer = await seenAt(pages.b, { title: songTitle, slide: 2 })
      expect(newer - start).toBeLessThan(1000)
    })

    test('a state over the mesh the screens can’t draw is left out', async ({
      request,
    }) => {
      const [probe] = probes
      const { churchId, token } = joinTarget(service.url, links.probe)
      const snapshot = (await (
        await request.get(`${service.url}/live/churches/${churchId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).json()) as { seq: number; state: LiveState }
      const state = structuredClone(snapshot.state) as unknown as Record<
        string,
        unknown
      >
      state.slideHighlights = [{ id: 42, start: 0, end: 4 }]
      ;(
        state.temporaryContent as { data: { currentSlideIndex: number } }
      ).data.currentSlideIndex = 0
      probe?.broadcast({
        type: 'live',
        id: `broken${stamp}`,
        state: state as unknown as LiveState,
        prevSeq: snapshot.seq,
      })
      await sleep(1500)
      expect(await liveView(pages.b)).toEqual({ title: songTitle, slide: 2 })
    })

    test('a viewer’s device can’t change the slide over the mesh', async ({
      request,
    }) => {
      // A viewer's device sending a live state itself, as a rogue page might.
      const viewer = meshProbe(joinTarget(service.url, links.rogue))
      probes.push(viewer)
      await connectedTo(viewer, 3)
      const { churchId, token } = joinTarget(service.url, links.probe)
      const snapshot = (await (
        await request.get(`${service.url}/live/churches/${churchId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).json()) as { seq: number; state: LiveState }
      const state = structuredClone(snapshot.state)
      ;(
        state.temporaryContent?.data as { currentSlideIndex: number }
      ).currentSlideIndex = 1
      viewer.broadcast({
        type: 'live',
        id: `viewer${stamp}`,
        state,
        prevSeq: snapshot.seq + 100,
      })
      await sleep(2000)
      for (const page of [pages.a, pages.b]) {
        expect(await liveView(page)).toEqual({ title: songTitle, slide: 2 })
      }
    })

    test('a song edited on A shows on B within a second or two, and on C through the backend’s notice', async () => {
      const { a, b, c } = pages
      const ids = {
        a: (await findSong(a, songTitle)) as number,
        b: (await findSong(b, songTitle)) as number,
        c: (await findSong(c, songTitle)) as number,
      }
      const latencies = { b: [] as number[], c: [] as number[] }
      for (const round of [1, 2, 3]) {
        const renamed = `${songTitle} (renamed ${round})`
        const song = await pageApi(a, 'GET', `/api/songs/${ids.a}`)
        const onB = titleSeenAt(b, ids.b, renamed)
        const onC = titleSeenAt(c, ids.c, renamed)
        const start = Date.now()
        const saved = await pageApi(a, 'POST', '/api/songs', {
          ...(song.json?.data as object),
          id: ids.a,
          title: renamed,
        })
        expect(saved.status, JSON.stringify(saved.json)).toBe(200)
        latencies.b.push((await onB) - start)
        latencies.c.push((await onC) - start)
      }
      // biome-ignore lint/suspicious/noConsole: the measured latencies, for the report
      console.log(
        `[live-mesh] song edit A→B (mesh notice, ms): ${latencies.b.join(', ')}; A→C (backend notice): ${latencies.c.join(', ')}`,
      )
      // Up to two scheduler ticks to settle and be sent, then one segment read.
      expect(Math.max(...latencies.b)).toBeLessThan(3000)
      expect(Math.max(...latencies.c)).toBeLessThan(3000)
    })
  })
