import { usePermissions } from '~/provider/permissions-provider'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { TERMINAL_VIEW_PERMISSIONS } from '../../terminals/constants'
import type { MixingView } from '../../types'
import { tabArrangementSetting } from '../../utils/mixingSettings'
import {
  FIRST_ARRANGEMENT,
  isFirstArrangement,
  moveTab,
  setTabHidden,
} from '../utils/tabArrangement'

/**
 * Mixer's tabs on this device, for the row and for the list that arranges
 * them. `shown`: the row's, in order, with the open one even when it is hidden
 * (a link opened it). Agents is only for who may watch the terminals, or while
 * it is open.
 */
export function useTabArrangement(current: MixingView) {
  const [arrangement, setArrangement] = usePersistedStore(tabArrangementSetting)
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)

  const all = arrangement.order.filter(
    (view) => view !== 'agents' || view === current || canWatch,
  )
  const isHidden = (view: MixingView) => arrangement.hidden.includes(view)
  return {
    all,
    shown: all.filter((view) => view === current || !isHidden(view)),
    hiddenCount: all.filter(isHidden).length,
    isHidden,
    isFirst: isFirstArrangement(arrangement),
    move: (view: MixingView, to: MixingView) =>
      setArrangement(moveTab(arrangement, view, to)),
    setHidden: (view: MixingView, hidden: boolean) =>
      setArrangement(setTabHidden(arrangement, view, hidden)),
    reset: () => setArrangement(FIRST_ARRANGEMENT),
  }
}

export type TabArrangementState = ReturnType<typeof useTabArrangement>
