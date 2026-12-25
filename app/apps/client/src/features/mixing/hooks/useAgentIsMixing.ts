import { useEffect, useState } from 'react'

import { useMixChanges } from './useMixChanges'

/** An agent counts as mixing for this long after its last change. */
const ACTIVE_MS = 2 * 60_000

/** Whether an agent has made changes in the last two minutes. */
export function useAgentIsMixing(): boolean {
  const changes = useMixChanges(true)
  const lastAi = changes.data?.pages[0]?.changes.find(
    (change) => change.source === 'ai',
  )
  const [now, setNow] = useState(() => Date.now())
  const until = lastAi ? lastAi.at + ACTIVE_MS : 0

  useEffect(() => {
    setNow(Date.now())
    const left = until - Date.now()
    if (left <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), left)
    return () => clearTimeout(timer)
  }, [until])

  return until > now
}
