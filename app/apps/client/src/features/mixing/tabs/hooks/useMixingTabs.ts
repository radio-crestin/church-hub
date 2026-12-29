import { useTabArrangement } from './useTabArrangement'
import { useTabWindows } from './useTabWindows'
import type { MixingView } from '../../types'
import { DEFAULT_MIXING_VIEW } from '../../utils/isMixingView'

/** Mixer's tabs and what one can do with them: open, move, hide, or put in a window of its own. */
export function useMixingTabs(
  current: MixingView,
  onView: (view: MixingView) => void,
) {
  const arrangement = useTabArrangement(current)
  const windows = useTabWindows()
  return {
    current,
    arrangement,
    windows,
    /** Shows the tab here, or in its own window when it always opens there. */
    open: (view: MixingView) =>
      windows.isAlways(view) ? void windows.open(view) : onView(view),
    setHidden: (view: MixingView, hidden: boolean) => {
      arrangement.setHidden(view, hidden)
      if (hidden && view === current) onView(DEFAULT_MIXING_VIEW)
    },
  }
}

export type MixingTabsState = ReturnType<typeof useMixingTabs>
