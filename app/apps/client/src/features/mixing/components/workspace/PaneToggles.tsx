import {
  CircleDot,
  History,
  MessagesSquare,
  PanelBottom,
  PanelLeft,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import type { TooltipSide } from '~/ui/tooltip/placeTooltip'
import { BarIconButton } from './BarIconButton'
import { PANE_KEYS } from './paneKeys'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { MixingPane } from '../../types'

interface PaneTogglesProps {
  panes: MixingPane[]
  layout: PaneLayout
  onToggle: (pane: MixingPane) => void
  /** Beside the stripe they sit on. */
  tooltipPosition: TooltipSide
  /** Panes where something waits for the person: a blue dot on them. */
  attention?: Partial<Record<MixingPane, string>>
}

const ICONS = {
  browser: PanelLeft,
  detail: PanelBottom,
  changes: History,
  agent: MessagesSquare,
  recordings: CircleDot,
}

/** Show or hide panes, a column of icons on a stripe, each named with its shortcut. */
export function PaneToggles({
  panes,
  layout,
  onToggle,
  tooltipPosition,
  attention = {},
}: PaneTogglesProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      {panes.map((pane) => {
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
            tooltipPosition={tooltipPosition}
            attention={attention[pane]}
          >
            <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </BarIconButton>
        )
      })}
    </div>
  )
}
