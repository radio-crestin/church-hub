import type { Page } from '@playwright/test'

import { LAN_HOST } from './lan-address'

/** What a page on the church network may ask with no encryption (lan-door.api.spec.ts). */
const DOOR = [
  /^GET \/api\/direct-link$/,
  /^POST \/api\/direct-link\/moves\/[\w-]+$/,
  /^GET \/api\/auth\/user\/[\w%-]+$/,
  // A screen's page asks first whether it is a livestream one.
  /^GET \/api\/screens\/\d+$/,
]

/**
 * What crosses the church network unencrypted from this page on: everything
 * its browser sends to the computer's open address, but the app's own files
 * and what opens the encrypted link. Empty: nothing anyone could read.
 */
export function openTraffic(page: Page): string[] {
  const seen: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.hostname !== LAN_HOST) return
    const asked = `${request.method()} ${url.pathname}`
    const isFile =
      request.method() === 'GET' && !url.pathname.startsWith('/api')
    if (!isFile && !DOOR.some((allowed) => allowed.test(asked))) {
      seen.push(asked)
    }
  })
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).hostname === LAN_HOST) seen.push(socket.url())
  })
  return seen
}
