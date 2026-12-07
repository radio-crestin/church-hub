import { expect } from '@playwright/test'

import {
  createLiveMesh,
  type LiveMesh,
} from '../../../server/src/service/live-mesh/createLiveMesh'
import { weriftMeshRtc } from '../../../server/src/service/live-mesh/weriftMeshRtc'
import type { LiveTarget } from '../../../server/src/service/live-sync/liveUrl'

/** The church and device token a join link carries (parseJoinLink). */
export function joinTarget(serviceUrl: string, joinUrl: string): LiveTarget {
  const params = new URLSearchParams(joinUrl.split('#')[1])
  return {
    serviceUrl,
    churchId: (params.get('c') ?? '').slice(0, 16),
    token: params.get('t') ?? '',
  }
}

/**
 * A device of the church in its WebRTC mesh, run by the spec itself (the
 * PC's mesh on werift, with a device's token): it sees which peers are
 * connected, and sends what a real device would, or what a rogue one might.
 */
export function meshProbe(target: LiveTarget): LiveMesh {
  return createLiveMesh(target, {
    rtc: weriftMeshRtc,
    headers: { Authorization: `Bearer ${target.token}` },
  })
}

/** Waits until `probe` is connected to at least `count` peers. */
export async function connectedTo(probe: LiveMesh, count: number) {
  await expect
    .poll(() => probe.connected().length, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(count)
}
