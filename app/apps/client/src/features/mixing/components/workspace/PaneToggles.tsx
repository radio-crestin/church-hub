import { History, PanelBottom, PanelLeft, PanelRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarIconButton } from './BarIconButton'
import { PANE_KEYS } from './paneKeys'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { MixingPane } from '../../types'

interface PaneTogglesProps {
  layout: PaneLayout
  onToggle: (pane: MixingPane) => void
}

const ICONS = {
  browser: PanelLeft,
  detail: PanelBottom,
  changes: History,
  agent: PanelRight,
}
const PANES: MixingPane[] = ['browser', 'detail', 'changes', 'agent']

/** Show or hide the browser, the Detail, Changes and agent panes. */
export function PaneToggles({ layout, onToggle }: PaneTogglesProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {PANES.map((pane) => {
        const Icon = ICONS[pane]
        return (
          <BarIconButton
            key={pane}
            label={t('bar.pane', {
              pane: t(`panes.${pane}`),
              key: formatShortcutForDisplay(
                `CommandOrControl+Alt+${PANE_KEYS[pane].toUpperCase()}`,
              ),
            })}
            pressed={layout[pane]}
            onClick={() => onToggle(pane)}
            testId={`mixing-pane-toggle-${pane}`}
          >
            <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </BarIconButton>
        )
      })}
    </div>
  )
}
