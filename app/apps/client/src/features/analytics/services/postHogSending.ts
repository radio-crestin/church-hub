import type { PostHogConfig } from 'posthog-js/dist/module.slim.js'

let sending = new AbortController()

/**
 * The fetch options PostHog sends every request with, under a new signal.
 * PostHog spreads fetch_options last into its fetch() calls (its type lists
 * only `cache`, hence the cast); with sendBeacon off (postHogOptions.ts),
 * every event batch, recording and retry goes through fetch.
 */
export function sendingOptions(): PostHogConfig['fetch_options'] {
  sending = new AbortController()
  return { signal: sending.signal } as PostHogConfig['fetch_options']
}

/**
 * Aborts what PostHog has queued, is retrying or is sending: before_send
 * only sees an event as it is captured, not the batch that later carries it,
 * so this is what keeps the last moments before a no from going out.
 */
export function stopSending(): void {
  sending.abort()
}
