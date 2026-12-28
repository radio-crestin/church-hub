import { type APIRequestContext, devices, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import {
  expectHeard,
  expectNothingHeard,
  measureSpeakers,
} from './helpers/heard-sound'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { PublicAppServer } from './helpers/public-app'
import { relayToService } from './helpers/relay-to-service'
import { setRemoteAccess } from './helpers/set-remote-access'
import { SyncService } from './helpers/sync-service'
import { findSong, onThePc, pageApi, waitForApp } from './helpers/web-app'
import { SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * Phones reach the church PC over WebRTC when it's online (T-174): a phone
 * that joined with a link (T-168) away from the church connects to the PC
 * through the PC's room on churchhub-backend's /signal routes, signs in with
 * its device token as its own user, and runs the full app on the PC's live
 * API and WebSocket events: a song saved on the PC reaches the phone at
 * once (with the PC out of reach, web-app-without-pc.spec.ts). Monitor audio
 * is heard there too, over that same connection (CH-425). The PC
 * refuses a token it doesn't know, and a revoked device's session.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve; a real phone away from the church connects by its public
// (STUN) address instead.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** Runs sync cycles until the PC has published everything it queued. */
async function publishAll(request: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        const status = (await (await request.get('/api/sync/status')).json())
          .data
        return status.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

/** Saves a song on the PC (a new one without `id`); returns its id. */
async function saveSong(
  request: APIRequestContext,
  song: { id?: number; title: string; lyrics: string },
): Promise<number> {
  const res = await request.post('/api/songs', {
    data: {
      id: song.id,
      title: song.title,
      slides: [{ content: `<p>${song.lyrics}</p>`, sortOrder: 0 }],
    },
  })
  expect(res.ok()).toBe(true)
  return (await res.json()).data.id
}

test.describe
  .serial('Phones reach the PC over WebRTC', () => {
    test.setTimeout(180_000)

    const userName = `E2E WebRTC ${Date.now()}`
    let userId = 0
    let joinUrl = ''
    let deviceId = ''
    let stopRelay = () => {}

    test.beforeAll(async ({ request }) => {
      // The public app's build (the whole app and its server) and the PC's
      // first upload of its whole library (26k songs) take a while.
      test.setTimeout(300_000)
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      stopRelay = await relayToService(service.url)
      await publicApp.start()

      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      await setRemoteAccess(request, true)
      const user = await request.post('/api/users', {
        data: { name: userName, permissions: ['songs.view'] },
      })
      userId = (await user.json()).data.user.id
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId, name: 'E2E WebRTC phone' },
      })
      expect(minted.status()).toBe(201)
      const device = (await minted.json()).data
      joinUrl = device.joinUrl
      deviceId = device.deviceId
      await publishAll(request)
    })

    test.afterAll(async ({ request }) => {
      test.setTimeout(120_000)
      try {
        await setRemoteAccess(request, false)
        // Still connected, the next spec to connect would get a 409.
        expect((await request.delete('/api/sync/cloud')).ok()).toBe(true)
        if (userId) await request.delete(`/api/users/${userId}`)
      } finally {
        // Whatever failed, the ports are let go for the next spec.
        await publicApp.stop()
        stopRelay()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a phone joined by a short link reaches the PC’s live API as its own user and gets its songs at once; the worship team proposes from one, and the PC gets it', async ({
      browser,
      request,
    }) => {
      const url = new URL(joinUrl)
      const params = new URLSearchParams(url.hash.slice(1))
      expect(url.pathname).toMatch(/^\/[a-z0-9-]+\/join$/)
      expect([...params.keys()]).toEqual(['t', 's'])
      const found = await fetch(
        `${service.url}/sync/churches/by-slug${url.pathname.replace(/\/join$/, '')}/device`,
        { headers: { Authorization: `Bearer ${params.get('t')}` } },
      )
      expect(found.status).toBe(200)
      const { pc } = (await found.json()) as {
        pc: { room: string; relayUrl: string }
      }
      expect(pc.room).toMatch(/^[\w-]{16,}$/)
      expect(pc.relayUrl).toBe(SIGNALING_RELAY_URL)
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)

      // Signed in on the PC as the device's user, from elsewhere.
      const me = await pageApi(page, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: userName })
      expect((await pageApi(page, 'GET', '/api/system-token')).status).toBe(403)

      // The PC's WebSocket reaches the phone: a song saved on the PC is
      // announced at once, long before the cloud's next look.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const socket = new WebSocket('ws://church-pc.invalid/ws')
            const updated: number[] = []
            Object.assign(window, { e2eSongUpdates: updated })
            socket.onopen = () => resolve()
            socket.onmessage = (event) => {
              const message = JSON.parse(String(event.data))
              if (message.type === 'song_updated') {
                updated.push(message.payload.songId)
              }
            }
          }),
      )
      const title = `E2E Live ${Date.now()}`
      const id = await saveSong(request, { title, lyrics: 'Live from the PC' })
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { e2eSongUpdates: number[] })
                .e2eSongUpdates,
          ),
        )
        .toContain(id)
      // …and found by the PC's own search.
      expect(await findSong(page, title)).toBeTruthy()
      await phone.close()
      await test.step('the worship team proposes from a joined phone, and the PC gets it', async () => {
        const user = await request.post('/api/users', {
          data: {
            name: `E2E WebRTC worship ${Date.now()}`,
            permissions: ['songs.view', 'control_room.propose'],
          },
        })
        const proposerId = (await user.json()).data.user.id as number
        const minted = await request.post('/api/sync/cloud/devices', {
          data: { userId: proposerId, name: 'E2E worship phone' },
        })
        expect(minted.status()).toBe(201)
        const title = `E2E Proposed over WebRTC ${Date.now()}`
        const songId = await saveSong(request, { title, lyrics: 'Propose me' })
        const phone = await browser.newContext({ ...devices['Pixel 7'] })
        try {
          const page = await phone.newPage()
          await page.goto((await minted.json()).data.joinUrl)
          await waitForApp(page)
          expect(await onThePc(page)).toBe(true)

          // The song's page under the church's address, reached over the PC.
          const { origin, pathname } = new URL(page.url())
          const slug = pathname.split('/')[1]
          await page.goto(`${origin}/${slug}/songs/${songId}`)
          await waitForApp(page)
          expect(await onThePc(page)).toBe(true)
          await page.getByTestId('propose-button').click()
          const dialog = page.getByTestId('propose-dialog')
          await dialog.getByTestId('propose-note').fill('From the phone')
          await dialog.getByRole('button').last().click()
          await expect(dialog).toBeHidden()

          const { data } = await (await request.get('/api/proposals')).json()
          const proposal = (
            data as { id: string; title: string; note: string }[]
          ).find((p) => p.title === title)
          expect(proposal?.note).toBe('From the phone')
          await request.post(`/api/proposals/${proposal?.id}/dismiss`)
        } finally {
          await phone.close()
          await request.delete(`/api/users/${proposerId}`)
          await request.delete(`/api/songs/${songId}`)
        }
      })
    })

    test('Monitor audio from the church mixer is heard over the internet: joined, left, joined again', async ({
      browser,
      request,
    }) => {
      const tool = (name: string, input: Record<string, unknown>) =>
        request.post(`/api/mixing/tools/${name}`, { data: input })
      expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
      await tool('monitor_routing_apply', { mix: { kind: 'main' } })
      const user = await request.post('/api/users', {
        data: {
          name: `E2E WebRTC sound ${Date.now()}`,
          permissions: ['mixing.view'],
        },
      })
      const listenerId = (await user.json()).data.user.id as number
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId: listenerId, name: 'E2E listening phone' },
      })
      expect(minted.status()).toBe(201)
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      try {
        const page = await phone.newPage()
        await measureSpeakers(page)
        await page.goto((await minted.json()).data.joinUrl)
        await waitForApp(page)
        expect(await onThePc(page)).toBe(true)
        await page.goto(new URL('/mixing/monitor', page.url()).href)
        for (const _ of ['joined', 'joined again']) {
          await page
            .getByTestId('monitor-listen-main')
            .click({ timeout: 60_000 })
          await expect(page.getByTestId('monitor-now-label')).toHaveText(
            'Main L/R',
          )
          await expectHeard(page)
          await page.getByTestId('monitor-stop').click()
          await expectNothingHeard(page)
        }
      } finally {
        await phone.close()
        await tool('monitor_routing_release', { mix: { kind: 'main' } })
        await request.post('/api/mixing/disconnect')
        await request.delete(`/api/users/${listenerId}`)
      }
    })

    test('the PC refuses a device token the service doesn’t know, and slows down guessing; revoking the device ends the phone’s session', async ({
      browser,
      request,
    }) => {
      const statuses: number[] = []
      while (statuses.at(-1) !== 429 && statuses.length < 6) {
        const res = await request.post('/api/auth/device-login', {
          data: { token: 'not-a-device-token' },
        })
        statuses.push(res.status())
      }
      // Five refusals a minute, then 429 (a repeat run may start counted).
      expect(statuses.at(-1)).toBe(429)
      expect(statuses.slice(0, -1).every((status) => status === 401)).toBe(true)
      await test.step('revoking the device ends the phone’s session on the PC', async () => {
        const phone = await browser.newContext({ ...devices['Pixel 7'] })
        const page = await phone.newPage()
        await page.goto(joinUrl)
        await waitForApp(page)
        expect(await onThePc(page)).toBe(true)
        // A route that needs the session (songs.view), unlike public /me.
        const songs = async () =>
          (await pageApi(page, 'GET', '/api/songs?limit=1')).status
        expect(await songs()).toBe(200)

        const revoked = await request.delete(
          `/api/sync/cloud/devices/${deviceId}`,
        )
        expect(revoked.ok()).toBe(true)
        expect(await songs()).toBe(401)
        await phone.close()
      })
    })
  })
