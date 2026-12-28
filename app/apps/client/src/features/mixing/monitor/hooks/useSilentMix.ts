import { useEffect, useState } from 'react'

import type { MonitorPlayerControls } from './useMonitorPlayer'

/** Below the noise of any open mic: nothing is sent. */
const SILENT_DB = -70
/** Reports come twice a second: 5 s without a sound. */
const SILENT_REPORTS = 10

/** True once the mix being heard has carried no sound for 5 s. */
export function useSilentMix({
  subscribeStats,
}: Pick<MonitorPlayerControls, 'subscribeStats'>): boolean {
  const [silent, setSilent] = useState(false)
  useEffect(() => {
    let quiet = 0
    return subscribeStats((stats) => {
      const heard = !stats || stats.peakDb.some((db) => db > SILENT_DB)
      quiet = heard ? 0 : quiet + 1
      setSilent(quiet >= SILENT_REPORTS)
    })
  }, [subscribeStats])
  return silent
}
