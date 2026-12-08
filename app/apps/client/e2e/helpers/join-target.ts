import { expect } from '@playwright/test'

import type { LiveTarget } from '../../../server/src/service/live-sync/liveUrl'

/**
 * The church and device token a join link carries (parseJoinLink): a long
 * link names the church; a short one (`/<slug>/join#t=…`) is asked of the
 * service by its address, as the web app does.
 */
export async function joinTarget(
  serviceUrl: string,
  joinUrl: string,
): Promise<LiveTarget> {
  const params = new URLSearchParams(new URL(joinUrl).hash.slice(1))
  const token = params.get('t') ?? ''
  const church = params.get('c')
  if (church) return { serviceUrl, churchId: church.slice(0, 16), token }
  const { churchId } = await joinedDevice(serviceUrl, joinUrl)
  return { serviceUrl, churchId, token }
}

/**
 * What the service answers a short join link's device: its church, and
 * where the PC answers (`pc`, which the link no longer carries).
 */
export async function joinedDevice(
  serviceUrl: string,
  joinUrl: string,
): Promise<{ churchId: string; pc?: { room: string; relayUrl: string } }> {
  const url = new URL(joinUrl)
  const token = new URLSearchParams(url.hash.slice(1)).get('t')
  const slug = url.pathname.split('/')[1]
  const response = await fetch(
    `${serviceUrl}/sync/churches/by-slug/${slug}/device`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  expect(response.status).toBe(200)
  return response.json()
}
