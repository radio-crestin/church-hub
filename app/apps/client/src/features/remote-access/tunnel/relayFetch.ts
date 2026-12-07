import { fetch as tauriFetch } from '@tauri-apps/plugin-http'

import { isMobile, isTauri } from '~/config'

/** A relay that doesn't answer within this is taken as down. */
const RELAY_TIMEOUT_MS = 10_000

/**
 * fetch for the signaling relay. The phone app goes through Tauri's HTTP
 * client: the relay's CORS list doesn't know the app's origin. Every call
 * has a deadline, so a relay that hangs fails like one that is down
 * instead of holding the app on its start-up screen.
 */
export function relayFetch(url: string, init?: RequestInit): Promise<Response> {
  const withDeadline = {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(RELAY_TIMEOUT_MS),
  }
  return isTauri() && isMobile()
    ? tauriFetch(url, withDeadline)
    : window.fetch(url, withDeadline)
}
