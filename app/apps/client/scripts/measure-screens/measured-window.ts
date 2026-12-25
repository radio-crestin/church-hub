import {
  type Browser,
  type BrowserContext,
  type CDPSession,
  chromium,
  type Page,
} from '@playwright/test'

import type { Api } from './api'
import { installProbe } from './page-scripts'
import { USAGE_DATA_ANSWER_KEY } from '../../src/features/analytics/services/usageDataAnswerKey'

/** A PC's window: a large laptop's. */
export const VIEWPORT = { width: 1440, height: 900 }

export interface MeasuredBrowser {
  browser: Browser
  context: BrowserContext
  /** Its processes: the browser's own, the graphics one and the renderers. */
  processes(): Promise<{ type: string; id: number }[]>
}

/** Chromium, the engine WebView2 gives the app on Windows, signed in to it. */
export async function launchMeasuredBrowser(
  api: Api,
): Promise<MeasuredBrowser> {
  const browser = await chromium.launch({
    channel: 'chromium',
    args: [
      '--js-flags=--expose-gc',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const context = await browser.newContext({
    baseURL: api.url,
    viewport: VIEWPORT,
  })
  await context.addCookies(api.cookies)
  await context.addInitScript(
    (key) => localStorage.setItem(key, 'declined'),
    USAGE_DATA_ANSWER_KEY,
  )
  await context.addInitScript(installProbe)
  const cdp = await browser.newBrowserCDPSession()
  return {
    browser,
    context,
    processes: async () =>
      (await cdp.send('SystemInfo.getProcessInfo')).processInfo,
  }
}

export interface MeasuredWindow {
  page: Page
  cdp: CDPSession
  /** Requests sent so far, by "GET /api/…". */
  requests: Record<string, number>
  errors: string[]
}

/**
 * With `inFront`, in a desktop window of its own, as the projector's is: a tab
 * behind another one draws only once a second.
 */
export async function openWindow(
  { browser, context }: MeasuredBrowser,
  path: string,
  { inFront = false } = {},
): Promise<MeasuredWindow> {
  const page = inFront
    ? await newDesktopWindow(browser, context)
    : await context.newPage()
  const cdp = await context.newCDPSession(page)
  const requests: Record<string, number> = {}
  const errors: string[] = []
  page.on('request', (request) => {
    const { protocol, pathname } = new URL(request.url())
    if (!protocol.startsWith('http') || pathname.startsWith('/favicon')) return
    const kind = `${request.method()} ${pathname.replace(/[0-9a-f-]{36}/, '<id>').replace(/^\/assets\/.*/, '/assets')}`
    requests[kind] = (requests[kind] ?? 0) + 1
  })
  page.on('pageerror', (error) => errors.push(error.message.slice(0, 200)))
  await cdp.send('Performance.enable')
  await page.goto(path)
  return { page, cdp, requests, errors }
}

/** The context's second window, or a later one: Playwright itself opens tabs. */
async function newDesktopWindow(browser: Browser, context: BrowserContext) {
  const tab = await context.newCDPSession(context.pages()[0])
  const { targetInfo } = await tab.send('Target.getTargetInfo')
  const cdp = await browser.newBrowserCDPSession()
  const [page] = await Promise.all([
    context.waitForEvent('page'),
    cdp.send('Target.createTarget', {
      url: 'about:blank',
      newWindow: true,
      browserContextId: targetInfo.browserContextId,
    }),
  ])
  await cdp.detach()
  return page
}

/** The window's counters now, after a garbage collection when `collect`. */
export async function windowCounters(
  { cdp }: { cdp: Pick<CDPSession, 'send'> },
  collect = false,
) {
  if (collect) {
    await cdp.send('HeapProfiler.collectGarbage')
    await cdp.send('HeapProfiler.collectGarbage')
  }
  const { metrics } = await cdp.send('Performance.getMetrics')
  const metric = (name: string) =>
    metrics.find((m) => m.name === name)?.value ?? 0
  return {
    at: performance.now(),
    mainSeconds: metric('TaskDuration'),
    styleSeconds: metric('RecalcStyleDuration'),
    layoutSeconds: metric('LayoutDuration'),
    scriptSeconds: metric('ScriptDuration'),
    heapMb: metric('JSHeapUsedSize') / 2 ** 20,
    nodes: metric('Nodes'),
    listeners: metric('JSEventListeners'),
  }
}
