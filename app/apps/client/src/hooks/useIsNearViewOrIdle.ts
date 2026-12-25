import { useEffect, useState } from 'react'

import { yieldToIdle } from '~/utils/async-utils'
import { useIsNearView } from './useIsNearView'

/** The page's own first screen comes first. */
const PAGE_OPENS_MS = 1000
/** Longest a turn waits for an idle moment while the app is busy. */
const IDLE_WITHIN_MS = 2000

/** Those still out of view, each waiting for the one before it. */
let lastInLine: Promise<void> = Promise.resolve()

/**
 * useIsNearView for what is slow to draw: once the page is open and the app
 * idle, those further down get their turn too, one at a time, so that
 * scrolling to them finds them drawn instead of stopping to draw a whole row.
 */
export function useIsNearViewOrIdle<T extends Element>(margin?: string) {
  const [ref, isNear] = useIsNearView<T>(margin)
  const [hadIdleTurn, setHadIdleTurn] = useState(false)

  useEffect(() => {
    if (isNear) return
    let isWaiting = true
    const timer = setTimeout(() => {
      lastInLine = lastInLine.then(async () => {
        if (!isWaiting) return
        await yieldToIdle(IDLE_WITHIN_MS)
        if (isWaiting) setHadIdleTurn(true)
      })
    }, PAGE_OPENS_MS)
    return () => {
      isWaiting = false
      clearTimeout(timer)
    }
  }, [isNear])

  return [ref, isNear || hadIdleTurn] as const
}
