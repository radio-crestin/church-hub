import { fetch as tauriFetch } from '@tauri-apps/plugin-http'

import { getStoredLink } from '~/features/direct-link/service/storedLink'
import { getStoredApiUrl } from '~/service/api-url/getStoredApiUrl'

/**
 * The phone app's own clients send in the open: never to a computer known to
 * take encrypted requests only, though its tunnel is down for now.
 */
export function requireOpenComputer(url: string): void {
  if (getStoredLink() === null) return
  const api = getStoredApiUrl()
  if (api && new URL(url).host === new URL(api).host) {
    throw new TypeError('The encrypted connection to the computer is down')
  }
}

/**
 * fetch by the phone app's own HTTP client (Tauri's). `signal` stops the
 * request until it is answered; who reads a long answer cancels its body.
 * Passed on as it is, the client would also cancel a request that is over
 * (a time limit passing later, a page closed), which its Rust side refuses:
 * an unhandled error each time.
 */
export async function phoneFetch(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  requireOpenComputer(input)
  const signal = init?.signal
  if (!signal) return tauriFetch(input, init)
  const waiting = new AbortController()
  const stop = () => waiting.abort()
  if (signal.aborted) stop()
  signal.addEventListener('abort', stop)
  try {
    return await tauriFetch(input, { ...init, signal: waiting.signal })
  } finally {
    signal.removeEventListener('abort', stop)
  }
}
