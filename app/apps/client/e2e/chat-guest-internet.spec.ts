import { type APIRequestContext, expect, test } from '@playwright/test'

import { addRoom, type ChatRoom, deleteRooms } from './helpers/chat-api'
import { pcRoomOpen } from './helpers/pc-room-open'
import { PublicAppServer } from './helpers/public-app'
import { startSignalingRelay } from './helpers/signaling-relay'
import {
  PUBLIC_APP_URL,
  SERVER_BASE_URL,
  SIGNALING_RELAY_URL,
} from '../playwright.config'

/**
 * A guest link over the internet, as screen links reach the PC: the public
 * web app's guest page, with the PC's relay and room and the token in the
 * fragment, connects to the PC over WebRTC; the guest chooses a name and
 * writes in that room alone, until the link is revoked.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve; a real guest connects by its real address.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const publicApp = new PublicAppServer()
let stopRelay: () => Promise<void> = async () => {}
const rooms: ChatRoom[] = []

async function setRemoteAccess(request: APIRequestContext, enabled: boolean) {
  const res = await request.put('/api/remote-access', { data: { enabled } })
  expect(res.ok()).toBe(true)
  return (await res.json()).data as { secret: string; relay: string }
}

test.describe
  .serial('A guest link over the internet', () => {
    test.setTimeout(240_000)

    test.beforeAll(async () => {
      test.setTimeout(400_000)
      stopRelay = await startSignalingRelay(
        SIGNALING_RELAY_URL,
        `${SERVER_BASE_URL},${publicApp.url}`,
      )
      await publicApp.start()
    })

    test.afterAll(async ({ request }) => {
      await setRemoteAccess(request, false)
      await deleteRooms(request, rooms)
      await publicApp.stop()
      await stopRelay()
    })

    test('opens the room through the web app and WebRTC; a revoke ends it', async ({
      request,
      browser,
    }) => {
      const { secret, relay } = await setRemoteAccess(request, true)
      await expect
        .poll(() => pcRoomOpen(request), { timeout: 60_000 })
        .toBe(true)
      const room = await addRoom(request, `E2E Internet guests ${Date.now()}`)
      rooms.push(room)
      const made = (
        await (await request.post(`/api/chat/rooms/${room.id}/links`)).json()
      ).data as {
        id: string
        token: string
        endpoints: {
          internet: { publicAppUrl: string; relay: string; room: string }
        }
      }
      // The web app's address and the PC's room, never this computer's address.
      expect(made.endpoints.internet).toEqual({
        publicAppUrl: PUBLIC_APP_URL,
        relay,
        room: secret,
      })
      const fragment = new URLSearchParams({
        r: relay,
        h: secret,
        g: made.token,
      })

      const context = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      })
      const guest = await context.newPage()
      try {
        await guest.goto(`${PUBLIC_APP_URL}/chat/guest#${fragment}`)
        await expect(guest.getByTestId('chat-guest-name-form')).toContainText(
          room.name,
          { timeout: 60_000 },
        )
        await guest.getByTestId('chat-guest-name').fill('Maria')
        await guest.getByTestId('chat-guest-join').click()
        const hello = `From far away ${Date.now()}`
        await guest.getByTestId('chat-input').fill(hello)
        await guest.getByTestId('chat-input').press('Enter')
        await expect(
          guest.getByTestId('chat-message').filter({ hasText: hello }),
        ).toHaveAttribute('data-mine', 'true')

        const seen = (
          await (
            await request.get(`/api/chat/rooms/${room.id}/messages`)
          ).json()
        ).data.at(-1)
        expect(seen).toMatchObject({
          text: hello,
          senderName: 'Maria',
          guest: true,
        })

        await request.delete(`/api/chat/links/${made.id}`)
        await expect(guest.getByTestId('chat-guest-refused')).toBeVisible()
      } finally {
        await context.close()
      }
    })
  })
