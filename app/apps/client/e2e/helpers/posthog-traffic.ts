import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { gunzipSync } from 'node:zlib'
import type { Page, Request } from '@playwright/test'

/** What a page sends to PostHog, read from the requests it makes. */

export interface CapturedEvent {
  event: string
  properties: Record<string, unknown>
}

export interface PostHogTraffic {
  requests: string[]
  events: CapturedEvent[]
}

function decodeBody(request: Request): unknown[] {
  const buffer = request.postDataBuffer()
  if (!buffer?.length) return []
  let text: string
  try {
    text = gunzipSync(buffer).toString('utf8')
  } catch {
    text = buffer.toString('utf8')
  }
  if (text.startsWith('data=')) {
    text = Buffer.from(decodeURIComponent(text.slice(5)), 'base64').toString(
      'utf8',
    )
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return [] // not events (an OTLP logs payload, say): kept as a request only
  }
  if (Array.isArray(parsed)) return parsed
  const batch = (parsed as { batch?: unknown[] }).batch
  return batch ?? [parsed]
}

const require = createRequire(import.meta.url)

/** One of PostHog's scripts (`/static/lazy-recorder.js`), as its CDN would serve it; null if it has none by that name. */
function postHogScript(url: string): string | null {
  const name = url.match(/\/static\/([\w-]+)\.js/)?.[1]
  if (!name) return null
  try {
    return readFileSync(require.resolve(`posthog-js/dist/${name}.js`), 'utf8')
  } catch {
    return null
  }
}

/**
 * What PostHog's project settings answer: the recording on or off, and,
 * with `askForEverything`, every setting that would send more: network
 * requests and console messages in the replay, canvas images, unmasked
 * text and inputs, and console logs to PostHog's logs product.
 */
function remoteConfig(recording: boolean, askForEverything: boolean) {
  const everything = askForEverything && {
    consoleLogRecordingEnabled: true,
    networkPayloadCapture: { recordHeaders: true, recordBody: true },
    recordCanvas: true,
    masking: { maskAllInputs: false, maskTextSelector: null },
  }
  return {
    featureFlags: {},
    flags: {},
    capturePerformance: askForEverything && { network_timing: true },
    logs: askForEverything && { captureConsoleLogs: true },
    sessionRecording: recording ? { endpoint: '/s/', ...everything } : false,
  }
}

/**
 * Answers every PostHog request and keeps what was sent. The page looks like
 * a person's browser, not an automated one: PostHog drops a bot's events.
 * With `recording`, the project records the screen and PostHog's scripts are
 * served as its CDN would; with `askForEverything`, its settings ask for all
 * that would send more (remoteConfig).
 */
export async function interceptPostHog(
  page: Page,
  { recording = false, askForEverything = false } = {},
): Promise<PostHogTraffic> {
  const traffic: PostHogTraffic = { requests: [], events: [] }
  await page.addInitScript(() => {
    const ua = navigator.userAgent.replace('HeadlessChrome', 'Chrome')
    Object.defineProperty(Navigator.prototype, 'webdriver', {
      get: () => false,
    })
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua })
    Object.defineProperty(Navigator.prototype, 'userAgentData', {
      get: () => undefined,
    })
  })
  await page.route(/posthog\.com/, async (route) => {
    const request = route.request()
    traffic.requests.push(request.url())
    if (request.method() === 'POST') {
      for (const item of decodeBody(request)) {
        const { event, properties } = item as CapturedEvent
        if (event) traffic.events.push({ event, properties: properties ?? {} })
      }
    }
    if (request.url().includes('.js')) {
      const script = recording ? postHogScript(request.url()) : null
      return route.fulfill({
        contentType: 'text/javascript',
        body: script ?? '',
      })
    }
    if (/\/flags|\/config/.test(request.url())) {
      return route.fulfill({
        json: remoteConfig(recording, askForEverything),
      })
    }
    return route.fulfill({ json: { status: 1 } })
  })
  return traffic
}
