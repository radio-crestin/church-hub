import type { Page } from '@playwright/test'

/**
 * A TURN server for the relay to hand out (churchhub-backend's TURN_URLS and
 * TURN_SECRET), on a port where nothing listens: peers must still connect
 * directly when it is down.
 */
export const TURN_ENV = {
  TURN_URLS: 'turn:127.0.0.1:9?transport=udp',
  TURN_SECRET: 'e2e-turn-shared-secret-0123456789abcdef',
}

/** Records the ICE servers of every RTCPeerConnection the page makes. */
export async function recordIceServers(page: Page) {
  await page.addInitScript(() => {
    const configs: RTCConfiguration[] = []
    Object.assign(window, { __iceConfigs: configs })
    const Original = window.RTCPeerConnection
    window.RTCPeerConnection = class extends Original {
      constructor(config?: RTCConfiguration) {
        configs.push(config ?? {})
        super(config)
      }
    } as typeof RTCPeerConnection
  })
}

/** The TURN servers the page's connections were given. */
export function turnServersOf(page: Page) {
  return page.evaluate(() =>
    (window as unknown as { __iceConfigs: RTCConfiguration[] }).__iceConfigs
      .flatMap((config) => config.iceServers ?? [])
      .filter((server) => server.username),
  )
}
