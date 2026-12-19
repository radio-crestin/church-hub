import { useEffect } from 'react'

import { useWebSocket } from '~/features/presentation/hooks'
import { useDocumentVisible } from '~/hooks/useDocumentVisible'
import { watchMeters } from '../service/meterWatch'
import type { MeterSet } from '../types'

/**
 * Watches a set of meters while this component is on screen (CH-259): the
 * page visible and the component mounted. Like X AIR Edit, they keep moving
 * while another window has focus (an operator in OBS still sees them); hiding
 * the page or unmounting stops them, and the console stops streaming once
 * nobody watches. `rtaSource` points the analyser at a strip.
 */
export function useMeterWatch(
  sets: readonly MeterSet[],
  rtaSource: string | null = null,
  enabled = true,
): void {
  const { status } = useWebSocket()
  const visible = useDocumentVisible()
  const active = enabled && visible && status === 'connected'
  const setsKey = sets.join(',')

  useEffect(() => {
    if (!active || setsKey === '') return
    return watchMeters(setsKey.split(',') as MeterSet[], rtaSource)
  }, [active, setsKey, rtaSource])
}
