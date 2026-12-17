import type { BrowserContext, CDPSession, Page } from '@playwright/test'

import { round } from './sidecar-probe'

/** One app window (control, projector, stage) with its CDP counters. */
export interface MeteredWindow {
  name: string
  page: Page
  cdp: CDPSession
  counts: WindowCounts
}

interface WindowCounts {
  /** HTTP requests sent (WebSockets aren't requests here). */
  requests: number
  wsIn: number
  wsOut: number
  /** Main-thread time so far (CDP Performance), seconds. */
  taskSeconds: number
  recalcStyleSeconds: number
  layoutSeconds: number
  /** Each long task's duration so far (PerformanceObserver 'longtask'), ms. */
  longTasks: number[]
  at: number
}

/** What a window used over a phase. */
export interface WindowUse {
  httpPerMin: number
  wsInPerMin: number
  wsOutPerMin: number
  /** Main thread busy, % of the phase. */
  mainThreadPercent: number
  /** Of that, recalculating styles and laying out, % of the phase. */
  recalcStylePercent: number
  layoutPercent: number
  /** Tasks over 50 ms, and the longest one (ms; 0 when none). */
  longTasks: number
  longestTaskMs: number
}

declare global {
  interface Window {
    __longTasks?: number[]
  }
}

/** Collects every long task's duration in `window.__longTasks`. */
function recordLongTasks() {
  const tasks: number[] = []
  window.__longTasks = tasks
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) tasks.push(entry.duration)
  }).observe({ type: 'longtask', buffered: true })
}

/**
 * Opens `path` in a new window of `context`, counting its HTTP requests and
 * WebSocket messages (CDP Network) and its main-thread time (CDP
 * Performance), from before its first request. Chromium only.
 */
export async function openMeteredWindow(
  context: BrowserContext,
  name: string,
  path: string,
): Promise<MeteredWindow> {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const counts: WindowCounts = {
    requests: 0,
    wsIn: 0,
    wsOut: 0,
    taskSeconds: 0,
    recalcStyleSeconds: 0,
    layoutSeconds: 0,
    longTasks: [],
    at: 0,
  }
  cdp.on('Network.requestWillBeSent', () => counts.requests++)
  cdp.on('Network.webSocketFrameReceived', () => counts.wsIn++)
  cdp.on('Network.webSocketFrameSent', () => counts.wsOut++)
  await cdp.send('Network.enable')
  await cdp.send('Performance.enable')
  await page.addInitScript(recordLongTasks)
  await page.goto(path)
  return { name, page, cdp, counts }
}

/** A window's counters now, to measure a phase from. */
export async function windowMark(window: MeteredWindow): Promise<WindowCounts> {
  const { metrics } = await window.cdp.send('Performance.getMetrics')
  const metric = (name: string) =>
    metrics.find((m) => m.name === name)?.value ?? 0
  const longTasks = await window.page.evaluate(() => [
    ...(globalThis.window.__longTasks ?? []),
  ])
  return {
    ...window.counts,
    taskSeconds: metric('TaskDuration'),
    recalcStyleSeconds: metric('RecalcStyleDuration'),
    layoutSeconds: metric('LayoutDuration'),
    longTasks,
    at: Date.now(),
  }
}

export function windowUse(from: WindowCounts, to: WindowCounts): WindowUse {
  const seconds = (to.at - from.at) / 1000
  const perMin = (n: number) => round((n / seconds) * 60)
  const percent = (busy: number) => round((busy / seconds) * 100)
  const longTasks = to.longTasks.slice(from.longTasks.length)
  return {
    httpPerMin: perMin(to.requests - from.requests),
    wsInPerMin: perMin(to.wsIn - from.wsIn),
    wsOutPerMin: perMin(to.wsOut - from.wsOut),
    mainThreadPercent: percent(to.taskSeconds - from.taskSeconds),
    recalcStylePercent: percent(
      to.recalcStyleSeconds - from.recalcStyleSeconds,
    ),
    layoutPercent: percent(to.layoutSeconds - from.layoutSeconds),
    longTasks: longTasks.length,
    longestTaskMs: round(Math.max(0, ...longTasks)),
  }
}
