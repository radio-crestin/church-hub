import { useCallback, useRef } from 'react'

import { useMixingPanesHere } from './useMixingPanes'
import { useMixSelection } from './useMixSelection'
import type { StripTarget } from '../types'

/** What a press on a strip's name does: selects it, and opens its sound under the faders (a sheet on a phone). It never changes, so the strips aren't drawn again for it. */
export function useOpenStrip() {
  const { select } = useMixSelection()
  const panes = useRef(useMixingPanesHere())
  panes.current = useMixingPanesHere()
  return useCallback(
    (target: StripTarget) => {
      select(target)
      panes.current?.toggle('detail', true)
    },
    [select],
  )
}
