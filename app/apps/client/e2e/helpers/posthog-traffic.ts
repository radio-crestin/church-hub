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
  const parsed = JSON.parse(text) as unknown
  if (Array.isArray(parsed)) return parsed
  const batch = (parsed as { batch?: unknown[] }).batch
  return batch ?? [parsed]
}

/**
 * Answers every PostHog request and keeps what was sent. The page looks like
 * a person's browser, not an automated one: PostHog drops a bot's events.
 */
export async function interceptPostHog(page: Page): Promise<PostHogTraffic> {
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
      return route.fulfill({ contentType: 'text/javascript', body: '' })
    }
    if (request.url().includes('/flags')) {
      return route.fulfill({ json: { featureFlags: {}, flags: {} } })
    }
    return route.fulfill({ json: { status: 1 } })
  })
  return traffic
}
