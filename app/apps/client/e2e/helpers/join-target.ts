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
  const url = new URL(joinUrl)
  const params = new URLSearchParams(url.hash.slice(1))
  const token = params.get('t') ?? ''
  const church = params.get('c')
  if (church) return { serviceUrl, churchId: church.slice(0, 16), token }
  const slug = url.pathname.split('/')[1]
  const response = await fetch(
    `${serviceUrl}/sync/churches/by-slug/${slug}/device`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  expect(response.status).toBe(200)
  const { churchId } = (await response.json()) as { churchId: string }
  return { serviceUrl, churchId, token }
}
