import type { Page } from '@playwright/test'

import type { MeasuredBrowser, MeasuredWindow } from './measured-window'
import { windowCounters } from './measured-window'
import {
  forgetLongTasks,
  largestScroller,
  longestLongTask,
  openScreen,
  startFrames,
} from './page-scripts'
import { cpuSeconds, memoryMb, processTree } from './process-use'
import type { Screen } from './screens'

/** The page each screen is opened from: small, and still when idle. */
const NEUTRAL = '/settings/about'
const QUIET_MS = 500
const OPEN_CAP_MS = 12_000
/** What a screen still draws once it is open is done by then. */
const SETTLE_MS = 4000
const IDLE_MS = 5000
/** Wheel notches, down then up, one every 50 ms. */
const NOTCHES = 24
const NOTCH_PX = 240
const REOPENS = 4

export const round = (n: number, digits = 1) =>
  Math.round(n * 10 ** digits) / 10 ** digits

export interface Setup {
  app: { pid: number }
  measured: MeasuredBrowser
  window: MeasuredWindow
}

/** CPU of one core, %, by the window's own process, the rest of the browser's and the server's. */
interface CpuUse {
  window: number
  graphics: number
  server: number
}

export async function measureScreen(
  setup: Setup,
  screen: Screen,
  path: string,
  options: { reopens?: boolean; idleMs?: number } = {},
) {
  const { window } = setup
  const first = await openFrom(setup, screen, path)
  const again: Awaited<ReturnType<typeof openFrom>>[] = []
  for (let i = 0; i < 3; i++) again.push(await openFrom(setup, screen, path))
  await Bun.sleep(SETTLE_MS)
  const idle = await measureIdle(setup, options.idleMs ?? IDLE_MS)
  const scroll = await measureScroll(setup)
  const typing = await measureTyping(window, screen)
  const growth = options.reopens === false ? null : await reopen(window, path)
  return {
    screen: screen.id,
    path,
    first,
    again: middle(again),
    idle,
    scroll,
    typing,
    growth,
    errors: window.errors.splice(0),
  }
}

/** The opening whose length is the middle one. */
const middle = <T extends { settledMs: number }>(openings: T[]): T =>
  [...openings].sort((a, b) => a.settledMs - b.settledMs)[
    Math.floor(openings.length / 2)
  ]

async function openFrom(setup: Setup, screen: Screen, path: string) {
  const { window } = setup
  const { page } = window
  await page.evaluate(openScreen, {
    path: NEUTRAL,
    ready: null,
    quietMs: 300,
    capMs: 4000,
  })
  // A screen that asks before it is left would be measured in place of the next.
  const at = new URL(page.url()).pathname
  if (at !== NEUTRAL) throw new Error(`still on ${at}`)
  const before = { ...window.requests }
  const cpu = await cpuNow(setup)
  const counters = await windowCounters(window)
  await page.evaluate(forgetLongTasks)
  const opened = await page.evaluate(openScreen, {
    path,
    ready: screen.ready ?? null,
    quietMs: QUIET_MS,
    capMs: OPEN_CAP_MS,
  })
  const after = await windowCounters(window)
  const cpuAfter = await cpuNow(setup)
  return {
    ...opened,
    /** CPU time it took, ms: the window's process, and the server's. */
    cpuMs: Math.round((cpuAfter.window - cpu.window) * 1000),
    serverCpuMs: Math.round((cpuAfter.server - cpu.server) * 1000),
    longestTaskMs: await longestTask(window),
    mainMs: Math.round((after.mainSeconds - counters.mainSeconds) * 1000),
    requests: sent(before, window.requests),
  }
}

const longestTask = ({ page }: MeasuredWindow) => page.evaluate(longestLongTask)

function sent(before: Record<string, number>, now: Record<string, number>) {
  return Object.fromEntries(
    Object.entries(now)
      .map(([kind, n]) => [kind, n - (before[kind] ?? 0)] as const)
      .filter(([, n]) => n > 0),
  )
}

/** Each measured process group's CPU time now. */
async function cpuNow({ app, measured, window }: Setup) {
  const processes = await measured.processes()
  const renderer = await rendererOf(window, processes)
  const others = processes.filter(
    (p) => p.id !== renderer && p.type !== 'renderer',
  )
  const server = processTree(app.pid)
  return {
    at: performance.now(),
    window: cpuSeconds([renderer]),
    graphics: cpuSeconds(others.map((p) => p.id)),
    server: cpuSeconds(server),
    pids: {
      browser: processes.map((p) => p.id),
      server,
      renderer,
    },
  }
}

const rendererPids = new WeakMap<MeasuredWindow, number>()

/** The window's own renderer: the one whose CPU time grows as the page works. */
async function rendererOf(
  window: MeasuredWindow,
  processes: { type: string; id: number }[],
): Promise<number> {
  const known = rendererPids.get(window)
  if (known && processes.some((p) => p.id === known)) return known
  const renderers = processes.filter((p) => p.type === 'renderer')
  const before = renderers.map((p) => cpuSeconds([p.id]))
  await window.page.evaluate(() => {
    const until = performance.now() + 300
    while (performance.now() < until);
  })
  const used = renderers.map((p, i) => cpuSeconds([p.id]) - before[i])
  const pid = renderers[used.indexOf(Math.max(...used))].id
  rendererPids.set(window, pid)
  return pid
}

type CpuMark = Awaited<ReturnType<typeof cpuNow>>

function cpuUse(from: CpuMark, to: CpuMark): CpuUse {
  const seconds = (to.at - from.at) / 1000
  const percent = (key: keyof CpuUse) =>
    round(((to[key] - from[key]) / seconds) * 100)
  return {
    window: percent('window'),
    graphics: percent('graphics'),
    server: percent('server'),
  }
}

export async function measureIdle(setup: Setup, ms: number) {
  const { window } = setup
  const requests = { ...window.requests }
  const [cpu, counters] = [await cpuNow(setup), await windowCounters(window)]
  await window.page.evaluate(forgetLongTasks)
  await Bun.sleep(ms)
  const [cpuAfter, after] = [await cpuNow(setup), await windowCounters(window)]
  const longest = await longestTask(window)
  const seconds = (after.at - counters.at) / 1000
  const percent = (busy: number) => round((busy / seconds) * 100)
  const memory = await windowCounters(window, true)
  return {
    cpu: cpuUse(cpu, cpuAfter),
    mainPercent: percent(after.mainSeconds - counters.mainSeconds),
    scriptPercent: percent(after.scriptSeconds - counters.scriptSeconds),
    stylePercent: percent(after.styleSeconds - counters.styleSeconds),
    longestTaskMs: longest,
    requests: sent(requests, window.requests),
    heapMb: round(memory.heapMb),
    nodes: memory.nodes,
    listeners: memory.listeners,
    windowMb: memoryMb([cpuAfter.pids.renderer]),
    browserMb: memoryMb(cpuAfter.pids.browser),
    serverMb: memoryMb(cpuAfter.pids.server),
  }
}

async function measureScroll(setup: Setup) {
  const { window } = setup
  const area = await window.page.evaluate(largestScroller)
  if (!area) return null
  const cpu = await cpuNow(setup)
  await window.page.evaluate(forgetLongTasks)
  await window.page.evaluate(startFrames)
  const wheel = (deltaY: number) =>
    window.cdp
      .send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: area.x,
        y: area.y,
        deltaX: 0,
        deltaY,
      })
      .catch(() => {})
  for (const way of [1, -1])
    for (let i = 0; i < NOTCHES; i++) {
      void wheel(way * NOTCH_PX)
      await Bun.sleep(50)
    }
  await Bun.sleep(300)
  const gaps = await window.page.evaluate(() =>
    globalThis.window.__stopFrames(),
  )
  const used = cpuUse(cpu, await cpuNow(setup))
  return {
    hiddenPx: area.hidden,
    ...frames(gaps),
    longestTaskMs: await longestTask(window),
    cpu: used,
  }
}

/** How smooth: frames a second, and how many came later than two should. */
export function frames(gaps: number[]) {
  const sorted = [...gaps].sort((a, b) => a - b)
  const total = gaps.reduce((sum, gap) => sum + gap, 0)
  return {
    fps: round((gaps.length / total) * 1000),
    p95Ms: round(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
    worstMs: round(sorted.at(-1) ?? 0),
    lateFrames: gaps.filter((gap) => gap > 34).length,
    frames: gaps.length,
  }
}

async function measureTyping(window: MeasuredWindow, screen: Screen) {
  if (!screen.type) return null
  const { page } = window
  if (screen.press) await page.locator(screen.press).click()
  const field = page
    .locator(
      screen.type === true
        ? 'main input[type="text"], main input[type="search"], main input:not([type]), main textarea'
        : screen.type,
    )
    .filter({ visible: true })
    .first()
  await field.waitFor({ timeout: 2000 }).catch(() => {})
  if (!(await field.count())) return { missing: true as const }
  await field.click()
  await page.evaluate(forgetLongTasks)
  await page.evaluate(() => void (globalThis.window.__probe.keys.length = 0))
  const words = screen.words ?? 'Doamne ce mare'
  await page.keyboard.type(words, { delay: 90 })
  await Bun.sleep(1200)
  const keys = await page.evaluate(() => [...globalThis.window.__probe.keys])
  const longest = await longestTask(window)
  // As it was: nothing typed, nothing to save.
  for (const _ of words) await page.keyboard.press('Backspace')
  await Bun.sleep(300)
  await leaveUnsaved(page)
  return {
    keys: words.length,
    slowKeys: keys.filter((ms) => ms > 50).length,
    worstKeyMs: Math.max(0, ...keys),
    longestTaskMs: longest,
  }
}

/** Leaves the screen, and says yes when it asks to throw away what was typed. */
async function leaveUnsaved(page: Page) {
  await page.evaluate(openScreen, {
    path: NEUTRAL,
    ready: null,
    quietMs: 300,
    capMs: 4000,
  })
  const question = page.locator('dialog[open]')
  if (await question.count()) await question.getByRole('button').last().click()
}

/** Opens and leaves the screen a few times: what memory it didn't give back. */
async function reopen(window: MeasuredWindow, path: string) {
  const visit = (to: string) =>
    window.page.evaluate(openScreen, {
      path: to,
      ready: null,
      quietMs: 200,
      capMs: 3000,
    })
  await visit(NEUTRAL)
  const before = await windowCounters(window, true)
  for (let i = 0; i < REOPENS; i++) {
    await visit(path)
    await visit(NEUTRAL)
  }
  await Bun.sleep(500)
  const after = await windowCounters(window, true)
  return {
    reopens: REOPENS,
    heapMb: round(after.heapMb - before.heapMb, 2),
    nodes: after.nodes - before.nodes,
    listeners: after.listeners - before.listeners,
  }
}
