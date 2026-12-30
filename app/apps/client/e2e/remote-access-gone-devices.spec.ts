import { availableParallelism, loadavg } from 'node:os'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { inventedSongs } from './helpers/heavy-work/invented-songs'
import { startOperator } from './helpers/heavy-work/start-operator'
import { LAN_HOST } from './helpers/lan-address'
import { appOpened, signInFromLan } from './helpers/lan-device'
import { acrossNetwork, type LinkNetwork } from './helpers/link-network'
import { createUser, loginToken } from './helpers/mixing-user'
import { openPairedPhone } from './helpers/paired-phone'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { startSignalingRelay } from './helpers/signaling-relay'
import {
  checksTimingBudgets,
  MAX_LOAD_PER_CORE,
} from './helpers/timing-budgets'
import { TEST_LAN_PORT } from '../playwright.config'

/**
 * A device that listens to the mix over the encrypted link and goes without a
 * word (its Wi-Fi lost, its battery empty), or whose Wi-Fi is weak, costs
 * nobody else anything: whoever changes the slides sees each at once, all the
 * while the computer doesn't know yet, and what waits for the weak one stays
 * little enough for it to go on.
 */

test.use({
  launchOptions: {
    args: [
      '--disable-features=WebRtcHideLocalIpsWithMdns',
      `--host-resolver-rules=MAP ${LAN_HOST} 127.0.0.1`,
    ],
  },
})

/** On a machine with cores to spare, the slowest slide of all. */
const SLIDE_BUDGET_MS = 100
/** On any machine: the server stood still for seconds. */
const SLIDE_LIMIT_MS = 1500
/** A quarter of what the sound and the meters take. */
const WEAK_BYTES_PER_SECOND = 30_000
/** The sound that may wait before an answer to the weak one, a few seconds: it missed ten times that. */
const WAITING_PACKETS = 300
/** The computer's address on the church Wi-Fi, out of reach from here. */
const UNREACHABLE_COMPUTER = 'http://127.0.0.1:9'

const tool = async (
  request: APIRequestContext,
  name: string,
  data: Record<string, unknown>,
) => {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
}

async function listeners(request: APIRequestContext): Promise<number> {
  const res = await request.get('/api/mixing/monitor')
  const { streams } = (await res.json()).data as {
    streams: { listeners: number }[]
  }
  return streams.reduce((sum, stream) => sum + stream.listeners, 0)
}

/** The page listens to the main mix; answers how many packets it got so far. */
async function listen(page: Page, origin: string, token: string) {
  await page.evaluate(
    ([origin, token]) => {
      const url = `${origin.replace(/^http/, 'ws')}/api/mixing/monitor/stream?mix=main&token=${token}`
      const socket = new WebSocket(url)
      socket.binaryType = 'arraybuffer'
      const heard = { packets: 0 }
      socket.onmessage = ({ data }) => {
        if (typeof data !== 'string') heard.packets++
      }
      Object.assign(window, { heard })
    },
    [origin, token] as const,
  )
  const packets = () =>
    page.evaluate(
      () => (window as unknown as { heard: { packets: number } }).heard.packets,
    )
  await expect.poll(packets).toBeGreaterThan(50)
  return packets
}

/** The page watches the meters and the slides; answers when the slide it has now was put up. */
async function follow(page: Page, origin: string, token: string) {
  await page.evaluate(
    async ([origin, token]) => {
      const answer = await fetch('/api/mixing/meters/ticket', {
        method: 'POST',
      })
      const { ticket } = (await answer.json()).data
      const url = `${origin.replace(/^http/, 'ws')}/ws?token=${token}`
      const socket = new WebSocket(url)
      const followed = { slides: 0, shownAt: 0, meters: 0 }
      Object.assign(window, { followed })
      socket.onmessage = ({ data }) => {
        const { type, payload } = JSON.parse(data)
        if (type === 'mixing_meters') followed.meters++
        if (type !== 'presentation_state') return
        followed.slides++
        followed.shownAt = payload.updatedAt
      }
      socket.onopen = () =>
        socket.send(
          JSON.stringify({
            type: 'mixing_meters',
            payload: { sets: ['levels', 'rta', 'console'], ticket },
          }),
        )
    },
    [origin, token] as const,
  )
  const followed = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            followed: { slides: number; shownAt: number; meters: number }
          }
        ).followed,
    )
  await expect.poll(async () => (await followed()).meters).toBeGreaterThan(5)
  return followed
}

test('devices that vanish while they listen, and one with a weak Wi-Fi, never hold a slide back; the weak one gets the slides too', async ({
  request,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000)
  const stopRelay = await startSignalingRelay()
  expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
  await tool(request, 'osc_set_parameter', {
    params: ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
      address: `/config/routing/CARD/${block}`,
      value: `AN${block}`,
    })),
  })
  await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
  const [song] = inventedSongs('Gone', 1, 0)
  const saved = await request.post('/api/songs', { data: song })
  expect(saved.ok(), await saved.text()).toBe(true)
  const songId = (await saved.json()).data.id as number
  const userId = await createUser(request, ['mixing.view', 'control_room.view'])
  const token = await loginToken(baseURL as string, userId)
  const networks: LinkNetwork[] = []

  const atChurch = async (browser: Browser) => {
    const device = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const page = await device.newPage()
    const network = await acrossNetwork(page, Number(TEST_LAN_PORT))
    networks.push(network)
    await signInFromLan(page, token)
    await appOpened(page)
    return { page, network, origin: new URL(page.url()).origin }
  }

  try {
    const remote = await request.put('/api/remote-access', {
      data: { enabled: true },
    })
    const room = (await remote.json()).data as { secret: string; relay: string }
    const away = await openPairedPhone(browser, {
      token,
      pairing: { relay: room.relay, room: room.secret },
      computer: UNREACHABLE_COMPUTER,
    })
    await appOpened(away.app)
    const [first, second, weak] = await Promise.all([
      atChurch(browser),
      atChurch(browser),
      atChurch(browser),
    ])
    const [heardWeakly] = await Promise.all([
      listen(weak.page, weak.origin, token),
      listen(first.page, first.origin, token),
      listen(second.page, second.origin, token),
      listen(away.app, UNREACHABLE_COMPUTER, token),
    ])
    expect(await listeners(request)).toBe(4)
    const followedWeakly = await follow(weak.page, weak.origin, token)

    const operator = await startOperator(
      { baseURL: baseURL as string, log: '' },
      request,
      songId,
    )
    const goneAt = Date.now()
    first.network.isCut = true
    second.network.isCut = true
    weak.network.bytesPerSecond = WEAK_BYTES_PER_SECOND
    await away.phone.close()
    // Until the computer knows of all three that they are gone.
    await expect
      .poll(() => listeners(request), { timeout: 120_000, intervals: [500] })
      .toBeLessThanOrEqual(1)
    const noticedMs = Date.now() - goneAt

    // Its meters never kept the slides from the weak one: it had new ones
    // all along, and has the last one soon after it was put up.
    const { slides: seen, meters } = await followedWeakly()
    expect(meters).toBeGreaterThan(0)
    await expect
      .poll(async () => (await followedWeakly()).slides)
      .toBeGreaterThan(seen + 2)

    // The weak one goes on: what it asks is answered behind the little sound
    // that waited, not behind all it missed, and it still hears.
    const heardSoFar = await heardWeakly()
    const answered = await weak.page.evaluate(
      async () => (await fetch('/api/presentation/state')).status,
    )
    const heardByNow = await heardWeakly()
    expect(answered).toBe(200)
    await expect.poll(heardWeakly).toBeGreaterThan(heardByNow)

    const { slides, failed } = await operator.stop()
    const now = await request.get('/api/presentation/state')
    const { updatedAt } = (await now.json()).data as { updatedAt: number }
    await expect
      .poll(async () => (await followedWeakly()).shownAt)
      .toBe(updatedAt)
    const answers = slides.map(({ answeredMs }) => answeredMs)
    const shown = slides.map(({ shownMs }) => shownMs)
    const load = (loadavg()[0] ?? 0) / availableParallelism()
    const measured = `${slides.length} slides, at worst answered in ${Math.max(...answers)} ms and on the projector in ${Math.max(...shown)}; the devices known gone after ${noticedMs} ms; the weak one answered behind ${heardByNow - heardSoFar} packets of sound; load per core ${load.toFixed(2)}`
    // biome-ignore lint/suspicious/noConsole: the measured times, in the run's log
    console.log(measured)
    test.info().annotations.push({ type: 'slides', description: measured })
    expect(failed).toEqual([])
    expect(Math.min(...shown), 'a slide the projector never heard of').not.toBe(
      -1,
    )
    expect(Math.max(...answers, ...shown), measured).toBeLessThan(
      checksTimingBudgets && load <= MAX_LOAD_PER_CORE
        ? SLIDE_BUDGET_MS
        : SLIDE_LIMIT_MS,
    )
    expect(heardByNow - heardSoFar, measured).toBeLessThan(WAITING_PACKETS)
  } finally {
    for (const network of networks) network.close()
    await request.put('/api/remote-access', { data: { enabled: false } })
    await request.delete(`/api/users/${userId}`)
    await request.delete(`/api/songs/${songId}`)
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    await request.post('/api/mixing/disconnect')
    await stopRelay()
  }
})
