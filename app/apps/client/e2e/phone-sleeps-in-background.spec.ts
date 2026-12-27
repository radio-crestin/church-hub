import { expect, type Page, test } from '@playwright/test'

import { openPairedPhone } from './helpers/paired-phone'
import { startSignalingRelay } from './helpers/signaling-relay'

/**
 * The phone app in the background (CH-265): an Android WebView keeps running
 * its timers, socket and WebRTC there, waking the radio for a screen nobody
 * sees. Past 30 s hidden (SLEEP_AFTER_MS, features/phone-sleep) the app lets
 * go of the computer, its tunnel and socket closed and nothing retried; a
 * quick look at another app keeps them. Shown again, it connects at once.
 */

// As in remote-access.spec.ts: host addresses, not mDNS names.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const UNREACHABLE_COMPUTER = 'http://127.0.0.1:9'
const SLEEP_AFTER_MS = 30_000

let stopRelay: () => Promise<void>
test.beforeAll(async () => {
  stopRelay = await startSignalingRelay()
})
test.afterAll(() => stopRelay())

/** Keeps the page's peer connections and counts what reaches it over them. */
async function watchTunnels(app: Page) {
  await app.addInitScript(() => {
    const peers: RTCPeerConnection[] = []
    let received = 0
    Object.assign(window, {
      __peers: peers,
      __received: () => received,
    })
    const Original = window.RTCPeerConnection
    window.RTCPeerConnection = class extends Original {
      constructor(config?: RTCConfiguration) {
        super(config)
        peers.push(this)
      }
      createDataChannel(label: string, init?: RTCDataChannelInit) {
        const channel = super.createDataChannel(label, init)
        channel.addEventListener('message', () => {
          received++
        })
        return channel
      }
    } as typeof RTCPeerConnection
  })
}

function tunnels(app: Page) {
  return app.evaluate(() => {
    const w = window as unknown as {
      __peers: RTCPeerConnection[]
      __received: () => number
    }
    return {
      states: w.__peers.map((peer) => peer.connectionState),
      received: w.__received(),
    }
  })
}

/** The phone going to the background, or coming back, as its webview says. */
async function setHidden(app: Page, hidden: boolean) {
  await app.evaluate((hidden) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (hidden ? 'hidden' : 'visible'),
    })
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hidden,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

async function reachesComputerAs(app: Page) {
  return app
    .evaluate(async (computer) => {
      const res = await fetch(`${computer}/api/auth/me`)
      return ((await res.json()) as { data: { name: string } | null }).data
        ?.name
    }, UNREACHABLE_COMPUTER)
    .catch(() => null)
}

test('a phone long in the background lets go of the computer and is back at once when shown', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000)
  const remote = await page.request.put('/api/remote-access', {
    data: { enabled: true },
  })
  const room = (await remote.json()).data as { secret: string; relay: string }
  const name = `Sleeping phone ${Date.now()}`
  const user = (
    await (
      await page.request.post('/api/users', {
        data: { name, permissions: ['songs.view', 'control_room.view'] },
      })
    ).json()
  ).data
  const song = (
    await (
      await page.request.post('/api/songs', {
        data: {
          title: `E2E sleeping phone song ${Date.now()}`,
          slides: [{ content: 'Slide one', sortOrder: 0 }],
        },
      })
    ).json()
  ).data
  try {
    const { phone, app } = await openPairedPhone(browser, {
      token: user.token as string,
      pairing: { relay: room.relay, room: room.secret },
      computer: UNREACHABLE_COMPUTER,
    })
    await watchTunnels(app)
    await app.reload()
    await expect
      .poll(() => reachesComputerAs(app), { timeout: 30_000 })
      .toBe(name)
    const before = await tunnels(app)
    expect(before.states.filter((s) => s === 'connected')).toHaveLength(1)

    // A quick look at another app: the tunnel stays as it is.
    await setHidden(app, true)
    await page.waitForTimeout(3000)
    await setHidden(app, false)
    expect((await tunnels(app)).states).toEqual(before.states)

    // Long in the background, the computer presenting meanwhile.
    await setHidden(app, true)
    await page.waitForTimeout(SLEEP_AFTER_MS + 2000)
    const asleep = await tunnels(app)
    await page.request.post('/api/presentation/temporary-song', {
      data: { songId: song.id, slideIndex: 0 },
    })
    await page.request.post('/api/presentation/clear-temporary')
    // Nothing may come through while it sleeps.
    await page.waitForTimeout(5000)
    const later = await tunnels(app)
    test.info().annotations.push({
      type: 'background',
      description: `after ${SLEEP_AFTER_MS + 2000} ms hidden: tunnels ${asleep.states.join(',')}; ${later.received - asleep.received} messages reached it as the computer presented`,
    })
    // The tunnel closed, nothing retried, and nothing reached the phone.
    expect(asleep.states).toEqual(before.states.map(() => 'closed'))
    expect(later).toEqual(asleep)

    // Shown again: a new tunnel at once, requests reaching the computer.
    const shown = performance.now()
    await setHidden(app, false)
    await expect
      .poll(() => reachesComputerAs(app), { timeout: 15_000 })
      .toBe(name)
    const wakeMs = Math.round(performance.now() - shown)
    test.info().annotations.push({
      type: 'wake',
      description: `back to the computer ${wakeMs} ms after being shown`,
    })
    const awake = await tunnels(app)
    expect(awake.states.at(-1)).toBe('connected')
    expect(awake.states).toHaveLength(before.states.length + 1)
    await phone.close()
  } finally {
    await page.request.put('/api/remote-access', { data: { enabled: false } })
    await page.request.post('/api/presentation/clear-temporary')
    await page.request.delete(`/api/songs/${song.id}`)
    await page.request.delete(`/api/users/${user.user.id}`)
  }
})
