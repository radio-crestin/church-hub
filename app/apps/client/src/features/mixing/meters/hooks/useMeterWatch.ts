import { useEffect } from 'react'

import { useWebSocket } from '~/features/presentation/hooks'
import { useDocumentVisible } from '~/hooks/useDocumentVisible'
import { useWindowFocused } from '~/hooks/useWindowFocused'
import { watchMeters } from '../service/meterWatch'
import type { MeterSet } from '../types'

/**
 * Watches a set of meters while this component is on screen (CH-259): the
 * page visible, its window focused and the component mounted. Hiding,
 * leaving the window or unmounting stops it; the console stops streaming
 * once nobody watches. `rtaSource` points the analyser at a strip.
 */
export function useMeterWatch(
  sets: readonly MeterSet[],
  rtaSource: string | null = null,
  enabled = true,
): void {
  const { status } = useWebSocket()
  const visible = useDocumentVisible()
  const focused = useWindowFocused()
  const active = enabled && visible && focused && status === 'connected'
  const setsKey = sets.join(',')

  useEffect(() => {
    if (!active || setsKey === '') return
    return watchMeters(setsKey.split(',') as MeterSet[], rtaSource)
  }, [active, setsKey, rtaSource])
}
