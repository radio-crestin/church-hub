import { fetch as tauriFetch } from '@tauri-apps/plugin-http'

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
