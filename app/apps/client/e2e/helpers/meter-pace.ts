import type { OscClient } from '@church-hub/mixer-osc'
import { expect, type Page } from '@playwright/test'

import { mainThreadsOf } from './main-threads'

/**
 * Whether the app brings a console's meters to the page at once, told apart
 * from a busy computer. A wall clock can't: on a computer out of CPU the
 * console's stand-in, the server and the page all stand still for half a
 * second, with nothing wrong in the app. So a wait counts only as far as
 * two witnesses saw it pass:
 *  - the console went on sending (a second listener on its meters), and
 *  - the server and the page went on answering (a ping over a socket of its
 *    own, 10 ms after each answer).
 * A level the app holds back, drops or doesn't ask for is overtaken by both.
 * Work of the app's own that holds up the server or the page stops the answers
 * too, but not its thread's CPU time, which stands still on a computer that
 * gives it none: such work counts as time passed.
 */

/** The wait between an answer and the next ping: that many ms passed, at least, for each answer. */
const PING_EVERY_MS = 10

interface MeterFrame {
  type: 'mixing_meters' | 'mixing_rta'
  at: number
  /** The display frame the page was at when it came. */
  displayFrame: number
  /** Channel 1's level, in a frame that has it. */
  level?: number
}

/** When an answered ping left the page, and when its answer came. */
interface Ping {
  sent: number
  answered: number
}

interface MeterPageLog {
  frames: MeterFrame[]
  pings: Ping[]
  displayFrame: number
}

/** Records, from the page's start, every meter frame its socket receives and every ping's answer. */
export async function logMeterFrames(page: Page): Promise<void> {
  await page.addInitScript((pingEvery) => {
    const log: MeterPageLog = { frames: [], pings: [], displayFrame: 0 }
    Object.assign(window, { meterLog: log })
    const nextFrame = window.requestAnimationFrame.bind(window)
    const count = () => {
      log.displayFrame++
      nextFrame(count)
    }
    nextFrame(count)

    const Native = window.WebSocket
    let pinging = false
    const pingBeside = (url: string) => {
      if (pinging) return
      pinging = true
      const socket = new Native(url)
      let sent = 0
      const ping = () => {
        if (socket.readyState !== Native.OPEN) return
        sent = Date.now()
        socket.send('{"type":"ping"}')
      }
      socket.addEventListener('open', ping)
      socket.addEventListener('close', () => {
        pinging = false
      })
      socket.addEventListener('message', (event) => {
        if (!String(event.data).startsWith('{"type":"pong"')) return
        log.pings.push({ sent, answered: Date.now() })
        setTimeout(ping, pingEvery)
      })
    }
    window.WebSocket = class extends Native {
      constructor(...args: ConstructorParameters<typeof WebSocket>) {
        super(...args)
        this.addEventListener('message', (event) => {
          if (typeof event.data !== 'string') return
          if (!event.data.startsWith('{"type":"mixing_')) return
          const message = JSON.parse(event.data)
          if (
            message.type !== 'mixing_meters' &&
            message.type !== 'mixing_rta'
          ) {
            return
          }
          log.frames.push({
            type: message.type,
            at: Date.now(),
            displayFrame: log.displayFrame,
            level: message.payload.levels?.['ch/01'],
          })
          pingBeside(this.url)
        })
      }
    }
  }, PING_EVERY_MS)
}

export const meterPageLog = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { meterLog: MeterPageLog }).meterLog,
  )

/** What the console sends, as heard beside the app: its clock's ticks, and channel 1's level in each. */
export interface ConsoleTicks {
  ticks: {
    at: number
    level: number
    /** The CPU time the server's and the page's threads have used so far, in ms. */
    worked: number[]
  }[]
  /** Notes the CPU time of the server and of `page`, once open, from now on. */
  watchWork(page: Page): Promise<void>
  stop(): void
}

/** Listens to the console's levels beside the app, under a name of its own. */
export function listenToConsole(osc: OscClient): ConsoleTicks {
  const ticks: ConsoleTicks['ticks'] = []
  let threads: (() => number)[] = []
  const stopListening = osc.onMessage(({ address, args }) => {
    if (address.replace(/^\//, '') !== 'witness') return
    // int32 count, then int16 values in dB × 256: the first is channel 1's.
    const level = (args[0] as Buffer).readInt16LE(4) / 256
    ticks.push({ at: Date.now(), level, worked: threads.map((ms) => ms()) })
  })
  const subscribe = () =>
    osc.send('/batchsubscribe', 'witness', '/meters/1', 0, 0, 1)
  subscribe()
  // A subscription lasts 10 s.
  const renewing = setInterval(subscribe, 2000)
  return {
    ticks,
    async watchWork(page) {
      threads = await mainThreadsOf(page)
    },
    stop() {
      clearInterval(renewing)
      osc.send('/unsubscribe', 'witness')
      stopListening()
    },
  }
}

/** The console's meter clock. */
const TICK_MS = 50

/** The ms of a wait in which the server and the page were answering: whole pings, there and back within it. */
export function answeredMs(pings: Ping[], from: number, to: number): number {
  return (
    pings.filter((ping) => ping.sent >= from && ping.answered <= to).length *
    PING_EVERY_MS
  )
}

/** The most ms of CPU time the server or the page used from the first of these ticks to the last. */
function workedMs(ticks: ConsoleTicks['ticks']): number {
  const last = ticks.at(-1)
  if (!last) return 0
  return Math.max(
    0,
    ...last.worked.map((ms, thread) => ms - (ticks[0]!.worked[thread] ?? ms)),
  )
}

/**
 * How well one kind of frame keeps up with the console from `from` on, once
 * both witnesses saw `seconds` pass: `missed`, the share of the console's
 * ticks that brought none before the server and the page answered a ping sent
 * after them, and `longestGap`, the longest wait between two, in the ms both
 * witnesses saw or the app itself was at work. A frame of meters counts only with channel 1's level in it:
 * the gain reduction comes in frames of its own, which would hide lost levels.
 */
export async function meterPace(
  page: Page,
  { ticks }: ConsoleTicks,
  type: MeterFrame['type'],
  { from, seconds }: { from: number; seconds: number },
) {
  // Answers come a little slower than PING_EVERY_MS apart: half of the time in them is plenty of witness.
  await expect
    .poll(
      async () => {
        const { pings } = await meterPageLog(page)
        const ticked = ticks.filter((tick) => tick.at >= from).length * TICK_MS
        const answered = answeredMs(pings, from, Date.now())
        return Math.min(ticked, answered * 2)
      },
      { timeout: 60_000 },
    )
    .toBeGreaterThanOrEqual(seconds * 1000)
  const to = Date.now()
  const { frames, pings } = await meterPageLog(page)
  const times = frames
    .filter((f) => f.type === type && f.at >= from && f.at <= to)
    .filter((f) => type === 'mixing_rta' || f.level !== undefined)
    .map((f) => f.at)
  const waits = [...times, to].map((until, i) => {
    const since = times[i - 1] ?? from
    // The last tick of a wait is the one its frame brings.
    const passed = ticks
      .filter((tick) => tick.at > since && tick.at < until)
      .slice(0, -1)
    return {
      missed: passed.filter((tick) => answeredMs(pings, tick.at, until) > 0)
        .length,
      ms: Math.min(
        passed.length * TICK_MS,
        Math.max(answeredMs(pings, since, until), workedMs(passed)),
      ),
    }
  })
  const missed = waits.reduce((sum, wait) => sum + wait.missed, 0)
  return {
    missed: missed / ticks.filter((t) => t.at >= from && t.at <= to).length,
    longestGap: Math.max(...waits.map((wait) => wait.ms)),
  }
}
