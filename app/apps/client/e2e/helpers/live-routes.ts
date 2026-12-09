import { type APIRequestContext, expect, type Response } from '@playwright/test'

import { joinTarget } from './join-target'
import { liveUrl } from '../../../server/src/service/live-sync/liveUrl'
import type { LiveSnapshot } from '../../../server/src/service/live-sync/types'

/** A browser server's write of its live state (PUT /live/churches/:id). */
export const isLiveWrite = (response: Response) =>
  response.request().method() === 'PUT' &&
  /^\/live\/churches\/[^/]+$/.test(new URL(response.url()).pathname)

/** The church's live state on the backend, read as a join link's device. */
export async function liveSnapshot(
  request: APIRequestContext,
  serviceUrl: string,
  joinUrl: string,
): Promise<LiveSnapshot> {
  const target = await joinTarget(serviceUrl, joinUrl)
  const res = await request.get(liveUrl(target), {
    headers: { Authorization: `Bearer ${target.token}` },
  })
  expect(res.ok()).toBe(true)
  return res.json()
}
