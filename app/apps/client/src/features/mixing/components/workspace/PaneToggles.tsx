import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarIconButton } from './BarIconButton'
import { PANE_ICONS, PANES } from './barIcons'
import { PANE_KEYS } from './paneKeys'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { MixingPane } from '../../types'

interface PaneTogglesProps {
  layout: PaneLayout
  onToggle: (pane: MixingPane, show: boolean) => void
}

/** Show or hide the browser, the Detail, Changes and agent panes. */
export function PaneToggles({ layout, onToggle }: PaneTogglesProps) {
  const { t } = useTranslation('mixing')
  return (
    <>
      {PANES.map((pane) => {
        const Icon = PANE_ICONS[pane]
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
            onClick={() => onToggle(pane, !layout[pane])}
            testId={`mixing-pane-toggle-${pane}`}
          >
            <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </BarIconButton>
        )
      })}
    </>
  )
}
