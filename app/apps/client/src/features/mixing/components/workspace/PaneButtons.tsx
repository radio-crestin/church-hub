import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarButton } from './BarButton'
import { PANES } from './barIcons'
import { PANE_KEYS } from './paneKeys'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import type { MixingPane } from '../../types'

/** The panels beside the view by name, in the control bar: grey while open, a press opens or closes one. `hidden`: those this view has no use for. */
export function PaneButtons({ hidden }: { hidden: ReadonlySet<MixingPane> }) {
  const { t } = useTranslation('mixing')
  const { layout, toggle } = useMixingPanes()
  return (
    <div
      role="group"
      aria-label={t('panes.label')}
      data-testid="mixing-pane-buttons"
      className="flex shrink-0 gap-0.5"
    >
      {PANES.filter((pane) => !hidden.has(pane)).map((pane) => (
        <BarButton
          key={pane}
          tooltip={t('bar.pane', {
            pane: t(`panes.${pane}`),
            key: formatShortcutForDisplay(
              `CommandOrControl+Alt+${PANE_KEYS[pane].toUpperCase()}`,
            ),
          })}
          pressed={layout[pane]}
          onClick={() => toggle(pane)}
          testId={`mixing-pane-button-${pane}`}
        >
          {t(`panes.${pane}`)}
        </BarButton>
      ))}
    </div>
  )
}
