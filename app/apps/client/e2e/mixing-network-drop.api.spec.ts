import { OscClient } from '@church-hub/mixer-osc'
import {
  startWingEmulator,
  startXr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { startFakeX32 } from './helpers/fake-x32'
import { type FlakyNetwork, startFlakyNetwork } from './helpers/flaky-network'
import { forgetSimulatedMixers } from './helpers/forget-simulated-mixers'

test.afterEach(({ request }) => forgetSimulatedMixers(request))

/**
 * The network drops while Church Hub reads a mixer: from the first moment it
 * says "connected", every fader is where the mixer has it, one moved during
 * the drop too. The same on every mixer, each simulated.
 */

interface Desk {
  port: number
  /** Someone moves a channel's fader on the mixer. */
  move(channel: number, db: number): void
  /** Told of each strip read (`ch/12`), before its answer goes out. */
  onRead(run: (strip: string) => void): void
  setNetwork(state: 'up' | 'down'): void
  /** Told as Church Hub first asks for its changes (a WING tells them over a connection of its own). */
  onAskedForChanges?(run: () => void): void
  close(): Promise<void>
}

/** Runs once, as Church Hub first asks the mixer behind this network for its changes. */
const askedForChanges = (network: FlakyNetwork) => (run: () => void) => {
  network.onSent = (address) => {
    if (!address.startsWith('/xremote')) return
    network.onSent = null
    run()
  }
}

const two = (n: number) => String(n).padStart(2, '0')
/** `ch/12/mix` → `ch/12`, as a WING says it. */
const stripOf = (node: string) =>
  node.replace(/^ch\/0?(\d+).*/, (_, n) => `ch/${n}`)

async function x32Desk(): Promise<Desk> {
  const x32 = await startFakeX32()
  const network = await startFlakyNetwork(x32.port)
  return {
    port: network.port,
    move: (channel, db) => x32.moveFader(channel, db),
    onRead: (run) => {
      x32.onRead = (node) => run(stripOf(node))
    },
    setNetwork: (state) => {
      network.isDown = state === 'down'
    },
    onAskedForChanges: askedForChanges(network),
    close: async () => {
      await network.close()
      await x32.close()
    },
  }
}

async function xairDesk(channels: number): Promise<Desk> {
  const xair = await startXr18Emulator({ port: 0, channels })
  const network = await startFlakyNetwork(xair.port)
  // Another app beside it: the X Air tells its apps what it changes, as it does a hand on it.
  const hand = new OscClient('127.0.0.1', xair.port)
  await hand.bind()
  return {
    port: network.port,
    move: (channel, db) =>
      hand.sendFloat(`/ch/${two(channel)}/mix/fader`, (db + 30) / 40),
    onRead: (run) => {
      xair.onRead = (node) => run(stripOf(node))
    },
    setNetwork: (state) => {
      network.isDown = state === 'down'
    },
    onAskedForChanges: askedForChanges(network),
    close: async () => {
      hand.close()
      await network.close()
      await xair.close()
    },
  }
}

async function wingDesk(): Promise<Desk> {
  const wing = await startWingEmulator()
  return {
    port: wing.port,
    move: (channel, db) => wing.move(`ch/${channel}/fdr`, db),
    onRead: (run) => {
      wing.onRead = run
    },
    setNetwork: (state) =>
      state === 'down' ? wing.leave() : wing.comeBack('now'),
    close: () => wing.close(),
  }
}

const MIXERS = [
  { name: 'X32', kind: 'x32', channels: 32, start: x32Desk },
  { name: 'XR18', kind: 'xair', channels: 16, start: () => xairDesk(16) },
  {
    name: 'small X Air, which never answers for channels 13 to 16',
    kind: 'xair',
    channels: 12,
    start: () => xairDesk(12),
  },
  { name: 'WING', kind: 'wing', channels: 40, start: wingDesk },
] as const

/** Shorter than Church Hub waits for an answer, longer, and long enough for it to call the mixer gone. */
const DROPS_MS = [600, 3000, 6000]
/** The strip it drops at, and one read by then, moved during the drop. */
const DROPS_AT = 'ch/9'
const MOVED = 4

const stateOf = async (request: APIRequestContext): Promise<string> =>
  (await (await request.get('/api/mixing/status')).json()).data.state

/**
 * Connects a mixer whose faders all stand at -5 dB, `prepare` having set what
 * goes wrong, and returns every fader as Church Hub shows it from the first
 * moment it says "connected", and what it said until then.
 */
async function connect(
  request: APIRequestContext,
  { kind, channels, start }: (typeof MIXERS)[number],
  prepare: (desk: Desk) => () => void,
) {
  const desk = await start()
  const all = Array.from({ length: channels }, (_, i) => i + 1)
  for (const n of all) desk.move(n, -5)
  const stop = prepare(desk)
  try {
    // Not waited for: what it says meanwhile counts too.
    const connecting = request.post('/api/mixing/connect', {
      data: { kind, host: '127.0.0.1', port: desk.port },
    })
    const said = new Set<string>()
    await expect
      .poll(
        async () => {
          const state = await stateOf(request)
          said.add(state)
          return state
        },
        { timeout: 45_000, intervals: [20] },
      )
      .toBe('connected')
    const res = await request.get('/api/mixing/state')
    expect(res.status(), await res.text()).toBe(200)
    const strips: { level: number }[] = (await res.json()).data.channels
    await connecting
    return { levels: all.map((n) => strips[n - 1]?.level), said: [...said] }
  } finally {
    stop()
    await request.post('/api/mixing/disconnect')
    await desk.close()
  }
}

/** All at -5 dB but the one that was moved. */
const expected = (channels: number, moved: number) =>
  Array.from({ length: channels }, (_, i) => (i + 1 === MOVED ? moved : -5))

/** Takes the network down for a while; `stop` ends that. */
function drops(desk: Desk) {
  let back: ReturnType<typeof setTimeout> | undefined
  return {
    drop: (ms: number) => {
      desk.setNetwork('down')
      back = setTimeout(() => desk.setNetwork('up'), ms)
    },
    stop: () => clearTimeout(back),
  }
}

for (const mixer of MIXERS) {
  const { name, channels } = mixer
  for (const awayMs of DROPS_MS) {
    test(`${name}: network away for ${awayMs} ms while it is first read, connected only once every fader is right`, async ({
      request,
    }) => {
      let isDropped = false
      const { levels, said } = await connect(request, mixer, (desk) => {
        const { drop, stop } = drops(desk)
        desk.onRead((strip) => {
          if (strip !== DROPS_AT || isDropped) return
          isDropped = true
          drop(awayMs)
          desk.move(MOVED, 0)
        })
        return stop
      })
      expect(isDropped, 'its network dropped').toBe(true)
      expect(levels).toEqual(expected(channels, 0))
      expect(said, 'it says so while it reads').toContain('reading')
    })
  }

  test(`${name}: network away in each of three reads, a fader moved each time, right once connected`, async ({
    request,
  }) => {
    const moves = [0, -10, 2]
    const { levels } = await connect(request, mixer, (desk) => {
      const { drop, stop } = drops(desk)
      let isMovedRead = false
      desk.onRead((strip) => {
        if (strip === `ch/${MOVED}`) isMovedRead = true
        if (strip !== DROPS_AT || !isMovedRead) return
        const db = moves.shift()
        if (db === undefined) return
        isMovedRead = false
        drop(600)
        desk.move(MOVED, db)
      })
      return stop
    })
    expect(moves, 'it dropped each time').toEqual([])
    expect(levels).toEqual(expected(channels, 2))
  })
}

for (const mixer of MIXERS.filter(({ kind }) => kind !== 'wing')) {
  const { name, channels } = mixer
  test(`${name}: network away as it is asked for its changes, a fader moved once read still shows`, async ({
    request,
  }) => {
    let isMoved = false
    const { levels } = await connect(request, mixer, (desk) => {
      const { drop, stop } = drops(desk)
      desk.onAskedForChanges?.(() => drop(700))
      desk.onRead((strip) => {
        if (strip !== DROPS_AT || isMoved) return
        isMoved = true
        desk.move(MOVED, 0)
      })
      return stop
    })
    expect(isMoved, 'it was moved').toBe(true)
    expect(levels).toEqual(expected(channels, 0))
  })

  test(`${name}: network that comes and goes for 5 s, no channel is taken for one it doesn't have`, async ({
    request,
  }) => {
    const { levels } = await connect(request, mixer, (desk) => {
      const start = Date.now()
      let next: ReturnType<typeof setTimeout>
      const turn = (state: 'up' | 'down') => {
        desk.setNetwork(state)
        if (state === 'up' && Date.now() - start > 5000) return
        next =
          state === 'down'
            ? setTimeout(turn, 400, 'up')
            : setTimeout(turn, 200, 'down')
      }
      desk.onRead((strip) => {
        if (strip !== DROPS_AT || next) return
        turn('down')
      })
      return () => clearTimeout(next)
    })
    expect(levels).toEqual(expected(channels, -5))
  })
}
