import { OscClient } from '@church-hub/mixer-osc'
import {
  startWingEmulator,
  startXr18Emulator,
  type WingEmulatorOptions,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { startFakeX32 } from './helpers/fake-x32'
import { forgetSimulatedMixers } from './helpers/forget-simulated-mixers'

/**
 * Someone moves a fader on the mixer while Church Hub reads it, right after
 * that fader's own value was read: Church Hub shows the move, on the first
 * connection and once the mixer was gone and is back, and nothing else it
 * heard before. The same on every mixer, each simulated.
 */

test.afterEach(({ request }) => forgetSimulatedMixers(request))

interface Desk {
  port: number
  /** Settles once the mixer tells Church Hub what is changed on it. */
  followed(): Promise<void>
  /** Someone moves a channel's fader; settles once the mixer has told its apps. */
  move(channel: number, db: number): Promise<void>
  /** Runs once a channel's fader was read, before the mixer's answer goes out. */
  onceRead(channel: number, run: () => Promise<void>): void
  close(): Promise<void>
}

const two = (n: number) => String(n).padStart(2, '0')

/** Runs the hook of `node` the first time it is read. */
const once = (node: string, run: () => Promise<void>) => {
  let isRead = false
  return (read: string) => {
    if (read !== node || isRead) return
    isRead = true
    return run()
  }
}

async function wingDesk(
  port?: number,
  options: WingEmulatorOptions = {},
): Promise<Desk> {
  const wing = await startWingEmulator({ port, ...options })
  if (port) {
    // One that is back is heard from its first answer on, whatever was sent to it before.
    wing.leave()
    wing.comeBack()
  }
  return {
    port: wing.port,
    followed: async () => {},
    move: async (channel, db) => wing.move(`ch/${channel}/fdr`, db),
    onceRead: (channel, run) => {
      wing.onRead = once(`ch/${channel}`, run)
    },
    close: () => wing.close(),
  }
}

/**
 * An X32 or an XR18 is asked for its changes every 2 s, also right after it
 * restarted: until then a move on it isn't told to anyone.
 */
const isFollowed = (desk: { followers(): number }) =>
  expect.poll(() => desk.followers(), { intervals: [5] }).toBeGreaterThan(0)

async function xairDesk(port = 0): Promise<Desk> {
  const xr18 = await startXr18Emulator({ ip: '127.0.0.1', port })
  // The XR18 tells its apps what another app changes, as it does a hand on it.
  const hand = new OscClient('127.0.0.1', xr18.port)
  await hand.bind()
  return {
    port: xr18.port,
    followed: () => isFollowed(xr18),
    move: async (channel, db) => {
      const fader = () => Number(xr18.mixer.scene.get(node)?.[1])
      const node = `/ch/${two(channel)}/mix`
      hand.sendFloat(`${node}/fader`, (db + 30) / 40)
      await expect.poll(fader, { intervals: [5] }).toBe(db)
    },
    onceRead: (channel, run) => {
      xr18.onRead = once(`ch/${two(channel)}/mix`, run)
    },
    close: async () => {
      hand.close()
      await xr18.close()
    },
  }
}

async function x32Desk(port?: number): Promise<Desk> {
  const x32 = await startFakeX32(port)
  return {
    port: x32.port,
    followed: () => isFollowed(x32),
    move: async (channel, db) => x32.moveFader(channel, db),
    onceRead: (channel, run) => {
      x32.onRead = once(`ch/${two(channel)}/mix`, run)
    },
    close: () => x32.close(),
  }
}

const MIXERS = [
  { name: 'X32', kind: 'x32', start: x32Desk },
  { name: 'XR18', kind: 'xair', start: xairDesk },
  { name: 'WING', kind: 'wing', start: wingDesk },
  {
    name: 'WING that refuses its own connection',
    kind: 'wing',
    start: (port?: number) => wingDesk(port, { locked: true }),
  },
  {
    name: 'WING that refuses its own connection late',
    kind: 'wing',
    start: (port?: number) =>
      wingDesk(port, { locked: true, refusesAfter: 300 }),
  },
  {
    name: 'WING that never says what its controls are',
    kind: 'wing',
    start: (port?: number) => wingDesk(port, { nameless: true }),
  },
] as const

const levels = async (
  request: APIRequestContext,
  channels: number[],
): Promise<number[]> => {
  const res = await request.get('/api/mixing/state')
  expect(res.status(), await res.text()).toBe(200)
  const strips = (await res.json()).data.channels
  return channels.map((n) => strips[n - 1].level)
}
const isNow = (request: APIRequestContext, state: string) =>
  expect
    .poll(
      async () =>
        (await (await request.get('/api/mixing/status')).json()).data.state,
      { timeout: 30_000, intervals: [20] },
    )
    .toBe(state)

/** A fader all the way down: where a mixer that just started has them. */
const DOWN = -90

for (const { name, kind, start } of MIXERS) {
  test(`${name}: a fader moved while it is read shows, on the first connection and once it is back`, async ({
    request,
  }) => {
    let desk: Desk = await start()
    const { port } = desk
    try {
      desk.onceRead(5, () => desk.move(5, -5))
      const connected = await request.post('/api/mixing/connect', {
        data: { kind, host: '127.0.0.1', port },
      })
      expect((await connected.json()).data.state).toBe('connected')
      await expect.poll(() => levels(request, [5])).toEqual([-5])
      await desk.move(6, -5)
      await expect.poll(() => levels(request, [5, 6])).toEqual([-5, -5])

      await desk.close()
      await isNow(request, 'reconnecting')
      desk = await start(port)
      await desk.move(7, 0)
      let own = 0
      desk.onceRead(6, async () => {
        await desk.followed()
        // Where it was before the mixer went: no change to Church Hub, but the read says it is down.
        await desk.move(6, -5)
        const res = await request.post('/api/mixing/apply', {
          data: {
            changes: [
              {
                target: { kind: 'channel', number: 8 },
                param: 'level',
                value: 0,
              },
            ],
          },
        })
        own = res.status()
      })
      await isNow(request, 'connected')
      await desk.move(9, -5)
      // 5 is as the read found it, 6 as it was moved since, 7 as it was moved while nobody listened.
      await expect
        .poll(() => levels(request, [5, 6, 7, 8, 9]))
        .toEqual([DOWN, -5, 0, DOWN, -5])
      expect(own, "Church Hub's own change is refused until then").toBe(409)
    } finally {
      await request.post('/api/mixing/disconnect')
      await desk.close()
    }
  })
}

test('WING that ends its own connection once it was read: a fader moved just before shows', async ({
  request,
}) => {
  const wing = await startWingEmulator({ locked: true, refusesAfter: 60_000 })
  try {
    const connected = await request.post('/api/mixing/connect', {
      data: { kind: 'wing', host: '127.0.0.1', port: wing.port },
    })
    expect((await connected.json()).data.state).toBe('connected')
    wing.move('ch/5/fdr', -5)
    wing.dropConnections()
    // Not connected for the moment it is read again.
    await expect(async () =>
      expect(await levels(request, [5])).toEqual([-5]),
    ).toPass({ timeout: 15_000 })
  } finally {
    await request.post('/api/mixing/disconnect')
    await wing.close()
  }
})

test('WING that never says what its controls are: slow to connect, and not read a second time meanwhile', async ({
  request,
}) => {
  const wing = await startWingEmulator({ nameless: true })
  let pings = 0
  // The last of the strips it reads.
  wing.onRead = (node) => {
    if (node === 'dca/16') pings ||= wing.pings
  }
  try {
    const connected = await request.post('/api/mixing/connect', {
      data: { kind: 'wing', host: '127.0.0.1', port: wing.port },
    })
    expect((await connected.json()).data.state).toBe('connected')
    // Asked who it is as it is connected and before it is read; one more is a heartbeat, whose answer reads it again.
    expect(pings).toBe(2)
  } finally {
    await request.post('/api/mixing/disconnect')
    await wing.close()
  }
})

test('WING whose network drops while it is read: connected only once every strip was read', async ({
  request,
}) => {
  const wing = await startWingEmulator()
  const channels = Array.from({ length: 40 }, (_, i) => i + 1)
  for (const n of channels) wing.move(`ch/${n}/fdr`, -5)
  let back: ReturnType<typeof setTimeout> | undefined
  wing.onRead = (node) => {
    if (node !== 'ch/12' || back) return
    wing.leave()
    // Longer than it is asked for a strip: 3 times, a second apart.
    back = setTimeout(() => wing.comeBack('now'), 4000)
  }
  try {
    await request.post('/api/mixing/connect', {
      data: { kind: 'wing', host: '127.0.0.1', port: wing.port },
    })
    await isNow(request, 'connected')
    expect(back, 'its network dropped').toBeDefined()
    expect(await levels(request, channels)).toEqual(channels.map(() => -5))
  } finally {
    clearTimeout(back)
    await request.post('/api/mixing/disconnect')
    await wing.close()
  }
})

/** Strips read among the very first: with nothing following the WING by then, their moves are lost. */
const FIRST_READ = [1, 2, 3, 4, 5, 6, 7, 8, 9]

for (const { name, options } of [
  { name: 'refuses its own connection', options: { locked: true } },
  { name: 'never says what its controls are', options: { nameless: true } },
]) {
  test(`WING that ${name}, away at first: once it is there, each fader moved right after its strip was read shows, the first ones too`, async ({
    request,
  }) => {
    const wing = await startWingEmulator(options)
    try {
      wing.leave()
      const connecting = await request.post('/api/mixing/connect', {
        data: { kind: 'wing', host: '127.0.0.1', port: wing.port },
      })
      expect((await connecting.json()).data.state).toBe('reconnecting')

      const unmoved = new Set(FIRST_READ.map((n) => `ch/${n}`))
      wing.onRead = (node) => {
        if (unmoved.delete(node)) wing.move(`${node}/fdr`, -5)
      }
      wing.comeBack()
      await isNow(request, 'connected')
      expect([...unmoved], 'every one of them was read').toEqual([])
      await expect
        .poll(() => levels(request, FIRST_READ))
        .toEqual(FIRST_READ.map(() => -5))
    } finally {
      await request.post('/api/mixing/disconnect')
      await wing.close()
    }
  })
}
