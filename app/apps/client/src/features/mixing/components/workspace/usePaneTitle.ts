import { useTranslation } from 'react-i18next'

import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixSelection } from '../../hooks/useMixSelection'
import type { MixingPane } from '../../types'
import { targetLabel } from '../../utils/targetLabel'

/** A pane's title: a channel's own is named after it. */
export function usePaneTitle() {
  const { t } = useTranslation('mixing')
  const { mix } = useMixingConsole()
  const { selected } = useMixSelection()
  return (pane: MixingPane) =>
    pane === 'detail' && selected
      ? targetLabel(selected, mix, t)
      : t(`panes.${pane}`)
}
