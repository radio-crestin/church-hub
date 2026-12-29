import { useCallback } from 'react'

import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixSelection } from '../../hooks/useMixSelection'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { mixerGroups } from '../../utils/mixerGroups'
import { stripTabSetting } from '../../utils/mixingSettings'
import { mixTargetKey } from '../../utils/mixValueKey'
import { openStripTab, tabGroups } from '../../utils/stripTabs'
import { stripTarget } from '../../utils/stripTarget'

/** ← → on a console's faders: the next strip its tab shows, Main last. */
export function useMoveSelection(showsDesk: boolean) {
  const { mix } = useMixingConsole()
  const { selectedKey, select } = useMixSelection()
  const [stripTab] = usePersistedStore(stripTabSetting)
  const effectSlots = useMixerTraits()?.effects ?? 0
  return useCallback(
    (step: number) => {
      if (!mix || !showsDesk) return
      const groups = mixerGroups(mix)
      const shown = tabGroups(
        groups,
        openStripTab(groups, stripTab, effectSlots),
      )
      const strips = [...shown.flatMap((group) => group.strips), mix.main]
      const index = strips.findIndex(
        (strip) => mixTargetKey(stripTarget(strip)) === selectedKey,
      )
      const next =
        strips[Math.min(strips.length - 1, Math.max(0, index + step))]
      if (next) select(stripTarget(next))
    },
    [mix, selectedKey, select, showsDesk, stripTab, effectSlots],
  )
}
