import { OscClient } from '@church-hub/mixer-osc'
import {
  startWingEmulator,
  startXr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { startFakeX32 } from './helpers/fake-x32'
import { startFlakyNetwork } from './helpers/flaky-network'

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
  close(): Promise<void>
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

for (const { name, kind, channels, start } of MIXERS) {
  for (const awayMs of DROPS_MS) {
    test(`${name}: network away for ${awayMs} ms while it is first read, connected only once every fader is right`, async ({
      request,
    }) => {
      const desk = await start()
      const all = Array.from({ length: channels }, (_, i) => i + 1)
      for (const n of all) desk.move(n, -5)
      let back: ReturnType<typeof setTimeout> | undefined
      desk.onRead((strip) => {
        if (strip !== DROPS_AT || back) return
        desk.setNetwork('down')
        desk.move(MOVED, 0)
        back = setTimeout(() => desk.setNetwork('up'), awayMs)
      })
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
              if (back) said.add(state)
              return state === 'connected' && back !== undefined
            },
            { timeout: 30_000, intervals: [20] },
          )
          .toBe(true)
        const res = await request.get('/api/mixing/state')
        expect(res.status(), await res.text()).toBe(200)
        const strips: { level: number }[] = (await res.json()).data.channels
        expect(all.map((n) => strips[n - 1]?.level)).toEqual(
          all.map((n) => (n === MOVED ? 0 : -5)),
        )
        expect([...said], 'it says so while it reads').toContain('reading')
        await connecting
      } finally {
        clearTimeout(back)
        await request.post('/api/mixing/disconnect')
        await desk.close()
      }
    })
  }
}
