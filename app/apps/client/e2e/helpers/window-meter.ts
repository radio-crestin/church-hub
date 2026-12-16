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
  /** Main-thread busy time so far (CDP TaskDuration), seconds. */
  taskSeconds: number
  at: number
}

/** What a window used over a phase. */
export interface WindowUse {
  httpPerMin: number
  wsInPerMin: number
  wsOutPerMin: number
  /** Main thread busy, % of the phase. */
  mainThreadPercent: number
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
    at: 0,
  }
  cdp.on('Network.requestWillBeSent', () => counts.requests++)
  cdp.on('Network.webSocketFrameReceived', () => counts.wsIn++)
  cdp.on('Network.webSocketFrameSent', () => counts.wsOut++)
  await cdp.send('Network.enable')
  await cdp.send('Performance.enable')
  await page.goto(path)
  return { name, page, cdp, counts }
}

/** A window's counters now, to measure a phase from. */
export async function windowMark(window: MeteredWindow): Promise<WindowCounts> {
  const { metrics } = await window.cdp.send('Performance.getMetrics')
  const task = metrics.find((metric) => metric.name === 'TaskDuration')
  return { ...window.counts, taskSeconds: task?.value ?? 0, at: Date.now() }
}

export function windowUse(from: WindowCounts, to: WindowCounts): WindowUse {
  const seconds = (to.at - from.at) / 1000
  const perMin = (n: number) => round((n / seconds) * 60)
  return {
    httpPerMin: perMin(to.requests - from.requests),
    wsInPerMin: perMin(to.wsIn - from.wsIn),
    wsOutPerMin: perMin(to.wsOut - from.wsOut),
    mainThreadPercent: round(
      ((to.taskSeconds - from.taskSeconds) / seconds) * 100,
    ),
  }
}
