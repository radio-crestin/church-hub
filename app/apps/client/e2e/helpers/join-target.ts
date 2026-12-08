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
