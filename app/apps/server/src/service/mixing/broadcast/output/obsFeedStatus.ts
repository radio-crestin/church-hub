import type { ObsFeedStatus } from '../types'

let status: ObsFeedStatus | null = null

/** What OBS had the last time Church Hub looked: its feed inputs, whether the backup is on air, other audio. */
export const obsFeedStatus = (): ObsFeedStatus | null => status

export function setObsFeedStatus(next: ObsFeedStatus | null): void {
  status = next
}
