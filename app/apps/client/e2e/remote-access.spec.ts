import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import type { BackendProcess } from './helpers/backend-process'
import { escapeRegExp } from './helpers/escape-reg-exp'
import { ExtraServer } from './helpers/extra-server'
import { startLegacyRelay } from './helpers/legacy-relay'
import { openPairedPhone, openPhoneApp } from './helpers/paired-phone'
import { setRemoteAccess } from './helpers/set-remote-access'
import { startSignalingRelay } from './helpers/signaling-relay'
import { TURN_ENV, turnServersOf } from './helpers/turn-relay'
import { SERVER_PORT, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * Remote access (CH-050): with "Reach this computer from anywhere" on in
 * Settings > Phones, the pairing code also carries the computer's room on the
 * signaling relay, and a paired phone app that can't reach the computer's
 * address (away from the church Wi-Fi) connects over WebRTC instead: its
 * requests and its WebSocket go through the tunnel, signed in as its own
 * account and never taken for the computer itself.
 */

// Chromium hides its host addresses behind mDNS names the computer's WebRTC
// peer can't resolve; a real phone away from the church connects by its
// public (STUN) address instead.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** The computer's address on the church Wi-Fi, out of reach from here. */
const UNREACHABLE_COMPUTER = 'http://127.0.0.1:9'

let stopRelay: () => Promise<void>
test.beforeAll(async () => {
  // With a TURN server to hand out, down: phones still connect directly.
  stopRelay = await startSignalingRelay(undefined, undefined, TURN_ENV)
})
test.afterAll(() => stopRelay())

/**
 * The account the phone's requests reach the computer as, through the
 * tunnel; null: they don't reach it.
 */
async function expectTunnelAs(app: Page, name: string | null) {
  const me = () =>
    app
      .evaluate(async (computer) => {
        const res = await fetch(`${computer}/api/auth/me`)
        return ((await res.json()) as { data: { name: string } | null }).data
          ?.name
      }, UNREACHABLE_COMPUTER)
      .catch(() => null)
  await expect.poll(me, { timeout: 30_000 }).toBe(name)
}

/** For each connection the phone began: how many others it was still trying. */
async function watchConnections(app: Page) {
  await app.addInitScript(() => {
    const peers: RTCPeerConnection[] = []
    const begunBeside: number[] = []
    Object.assign(window, { __begunBeside: begunBeside })
    const Original = window.RTCPeerConnection
    window.RTCPeerConnection = class extends Original {
      constructor(config?: RTCConfiguration) {
        super(config)
        begunBeside.push(
          peers.filter(
            ({ connectionState }) =>
              connectionState !== 'connected' && connectionState !== 'closed',
          ).length,
        )
        peers.push(this)
      }
    } as typeof RTCPeerConnection
  })
  return () =>
    app.evaluate(
      () => (window as unknown as { __begunBeside: number[] }).__begunBeside,
    )
}

test.describe('Remote access', () => {
  test.afterEach(async ({ page }) => {
    await setRemoteAccess(page.request, false)
  })

  test('the switch puts the computer’s room in the pairing code; a phone away from the church Wi-Fi reaches the computer over WebRTC', async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000)
    await setRemoteAccess(page.request, false)
    await page.goto('/settings/phones')
    const qr = page.getByTestId('pairing-qr')
    await expect(qr).toBeVisible()
    expect(await qr.getAttribute('data-url')).not.toContain('remote=')
    await page.getByTestId('remote-access-switch').click()
    await expect(qr).toHaveAttribute(
      'data-url',
      new RegExp(
        `[#&]remote=[\\w-]+&relay=${escapeRegExp(encodeURIComponent(SIGNALING_RELAY_URL))}`,
      ),
    )

    const room = await setRemoteAccess(page.request, true)
    const name = `Remote phone ${Date.now()}`
    const created = await page.request.post('/api/users', {
      data: { name, permissions: ['songs.view', 'control_room.view'] },
    })
    const { data } = await created.json()
    try {
      const { phone, app } = await openPairedPhone(browser, {
        token: data.token as string,
        pairing: { relay: room.relay, room: room.secret },
        computer: UNREACHABLE_COMPUTER,
      })

      // Requests reach the computer through the tunnel, as the phone's account…
      await expectTunnelAs(app, name)
      // …its connection given the relay's TURN server, with its own
      // short-lived credentials (coturn's REST scheme)…
      expect(await turnServersOf(app)).toEqual([
        {
          urls: [TURN_ENV.TURN_URLS],
          username: expect.stringMatching(/^\d+:[0-9a-f]{8}$/),
          credential: expect.any(String),
        },
      ])

      // …from elsewhere, never the computer itself: no localhost-only routes.
      const systemToken = await app.evaluate(async (computer) => {
        const res = await fetch(`${computer}/api/system-token`)
        return { status: res.status, body: await res.json() }
      }, UNREACHABLE_COMPUTER)
      expect(systemToken).toEqual({
        status: 403,
        body: { error: 'Only accessible from localhost' },
      })
      await phone.close()
    } finally {
      await page.request.delete(`/api/users/${data.user.id}`)
    }
  })

  test('a phone on the church network goes straight to the computer and never calls the hub; with the direct way broken or slow, the hub connects it without waiting for it', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    const room = await setRemoteAccess(page.request, true)
    const name = `Phone at church ${Date.now()}`
    const created = await page.request.post('/api/users', {
      data: { name, permissions: ['songs.view'] },
    })
    const { data } = await created.json()
    const { phone, app } = await openPairedPhone(browser, {
      token: data.token as string,
      pairing: { relay: room.relay, room: room.secret },
      computer: UNREACHABLE_COMPUTER,
    })
    try {
      // Its first connection tells it how to call the computer directly.
      await expectTunnelAs(app, name)
      const connectionsBegun = await watchConnections(app)
      let hubCalls: string[] = []
      app.on('request', (request) => {
        if (request.url().startsWith(SIGNALING_RELAY_URL))
          hubCalls.push(request.url())
      })
      /** Opened anew, `link` changed in what it keeps of the computer. */
      const openAnew = async (link: object = {}) => {
        await app.evaluate((link) => {
          const key = 'church-hub-direct-link'
          const kept = JSON.parse(localStorage.getItem(key) as string)
          localStorage.setItem(key, JSON.stringify({ ...kept, ...link }))
        }, link)
        hubCalls = []
        await app.reload()
        await expectTunnelAs(app, name)
      }

      await test.step('on the church network the hub hears nothing', async () => {
        // On a machine too busy for the direct way's head start, the hub is
        // rightly called too: opened again.
        await expect(async () => {
          await openAnew()
          expect(hubCalls).toEqual([])
          expect(await connectionsBegun()).toEqual([0])
        }).toPass()
      })

      await test.step('a direct way that can’t work: through the hub', async () => {
        await openAnew({ pwd: 'none' })
        expect(hubCalls).not.toEqual([])
        expect(await connectionsBegun()).toEqual([0, 0])
      })

      await test.step('one that doesn’t answer: through the hub, while it is still tried', async () => {
        await openAnew({ port: 9 })
        expect(hubCalls).not.toEqual([])
        expect(await connectionsBegun()).toEqual([0, 1])
      })
    } finally {
      await phone.close()
      await page.request.delete(`/api/users/${data.user.id}`)
    }
  })

  test('a phone paired when the room was still kept as `secret` reaches the computer, its storage taking the new name or not', async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000)
    const { relay, secret: room } = await setRemoteAccess(page.request, true)
    const name = `Older phone ${Date.now()}`
    const created = await page.request.post('/api/users', {
      data: { name, permissions: ['songs.view'] },
    })
    const { data } = await created.json()
    const { phone, app } = await openPhoneApp(browser, {})
    const kept = () =>
      app.evaluate(() =>
        JSON.parse(localStorage.getItem('church-hub-remote-pairing') ?? 'null'),
      )
    const old = { relay, secret: room }
    try {
      await app.evaluate(
        ([computer, token, pairing]) => {
          localStorage.setItem('church-hub-api-url', computer)
          localStorage.setItem('church-hub-user-auth', token)
          localStorage.setItem('church-hub-remote-pairing', pairing)
          localStorage.setItem('e2e-storage-full', 'yes')
        },
        [UNREACHABLE_COMPUTER, data.token as string, JSON.stringify(old)],
      )
      await app.addInitScript(() => {
        if (!localStorage.getItem('e2e-storage-full')) return
        const setItem = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
          if (key === 'church-hub-remote-pairing') {
            throw new DOMException('full', 'QuotaExceededError')
          }
          setItem.call(this, key, value)
        }
      })

      // Storage full: connected all the same, what it kept untouched.
      await app.reload()
      await expectTunnelAs(app, name)
      expect(await kept()).toEqual(old)

      // Room again: rewritten once, the room the same, and still connected.
      await app.evaluate(() => localStorage.removeItem('e2e-storage-full'))
      await app.reload()
      await expectTunnelAs(app, name)
      expect(await kept()).toEqual({ relay, room })
      await app.reload()
      await expectTunnelAs(app, name)
      expect(await kept()).toEqual({ relay, room })
    } finally {
      await phone.close()
      await page.request.delete(`/api/users/${data.user.id}`)
    }
  })
})

/**
 * A release that moves to a new backend (docs/backend-endpoint.md): the
 * computer opens its room on the new relay only, which its pairing code now
 * names. The legacy address passes its signaling calls on to that relay, so
 * phones paired before the move still reach the computer, and it never asks
 * the legacy address for anything itself (that used up Cloudflare's free KV
 * reads, CH-412).
 */
test.describe('Remote access after a move to a new backend', () => {
  const newRelay = `http://127.0.0.1:${SERVER_PORT + 601}`
  const legacyRelay = `http://127.0.0.1:${SERVER_PORT + 602}`
  let stopRelay: () => Promise<void>
  let legacy: BackendProcess
  let server: ExtraServer
  let api: APIRequestContext
  let room: { secret: string; relay: string }

  test.beforeAll(async () => {
    test.setTimeout(300_000)
    server = new ExtraServer()
    // The phone app's pages come from the computer that moved.
    stopRelay = await startSignalingRelay(newRelay, server.baseURL)
    legacy = await startLegacyRelay(legacyRelay, newRelay)
    await server.start({
      // As a release build with BACKEND_PUBLIC_URL set; the legacy backend
      // is a stand-in, and nothing on this machine overrides either.
      CHURCH_HUB_BUILD_BACKEND_URL: newRelay,
      CHURCH_HUB_LEGACY_BACKEND_URL: legacyRelay,
      CHURCH_HUB_BACKEND_URL: '',
      CHURCH_HUB_SIGNALING_URL: '',
    })
    api = await server.adminRequest()
    const res = await api.put('/api/remote-access', { data: { enabled: true } })
    expect(res.ok()).toBe(true)
    room = (await res.json()).data
  })

  test.afterAll(async () => {
    await api?.dispose()
    await server?.dispose()
    await Promise.all([stopRelay?.(), legacy?.stop()])
  })

  const isOpenOn = async (relay: string) =>
    (
      (await (await fetch(`${relay}/signal/${room.secret}/check`)).json()) as {
        active: boolean
      }
    ).active

  test('the pairing code names the new relay, a phone paired on the legacy address still reaches the computer, which never asks that address itself, and turning it off closes the room', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    expect(room.relay).toBe(newRelay)
    await expect.poll(() => isOpenOn(newRelay)).toBe(true)

    // Paired before the move: released phone apps hold that pairing.
    const name = `Moved phone ${Date.now()}`
    const created = await api.post('/api/users', {
      data: { name, permissions: ['songs.view', 'control_room.view'] },
    })
    const { data } = await created.json()
    try {
      const { phone, app } = await openPairedPhone(
        browser,
        {
          token: data.token as string,
          pairing: { relay: legacyRelay, room: room.secret },
          computer: UNREACHABLE_COMPUTER,
        },
        server.baseURL,
      )
      await expectTunnelAs(app, name)
      await phone.close()
      // The phone's calls went through the legacy address; the computer's
      // (opening its room, asking for phones) never do.
      expect(legacy.log()).toContain(`POST /signal/${room.secret}/offer`)
      expect(legacy.log()).not.toContain('/signal/register')
      expect(legacy.log()).not.toContain('/offers')
    } finally {
      await api.delete(`/api/users/${data.user.id}`)
    }

    const res = await api.put('/api/remote-access', {
      data: { enabled: false },
    })
    expect(res.ok()).toBe(true)
    expect(await isOpenOn(newRelay)).toBe(false)
    // As a phone still on the legacy address is told.
    expect(await isOpenOn(legacyRelay)).toBe(false)
  })
})
