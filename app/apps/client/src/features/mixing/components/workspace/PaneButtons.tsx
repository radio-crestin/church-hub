import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarButton } from './BarButton'
import { BarMark } from './BarMark'
import { BAR_PANES, PANE_ICONS } from './barIcons'
import { PANE_KEYS } from './paneKeys'
import { useMixingPanes } from '../../hooks/useMixingPanes'

interface PaneButtonsProps {
  /** An agent is mixing: a mark on Agent. */
  marksAgent: boolean
}

/** The panels used often, in the control bar: grey while open, a press opens or closes one. */
export function PaneButtons({ marksAgent }: PaneButtonsProps) {
  const { t } = useTranslation('mixing')
  const { isOpen, toggle } = useMixingPanes()
  return (
    <div
      role="group"
      aria-label={t('panes.label')}
      data-testid="mixing-bar-panes"
      className="flex shrink-0 gap-0.5"
    >
      {BAR_PANES.map((pane) => {
        const name = t('bar.pane', {
          pane: t(`panes.${pane}`),
          key: formatShortcutForDisplay(
            `CommandOrControl+Alt+${PANE_KEYS[pane].toUpperCase()}`,
          ),
        })
        const isMixing = pane === 'agent' && marksAgent
        return (
          <BarButton
            key={pane}
            icon={PANE_ICONS[pane]}
            tooltip={isMixing ? `${t('bar.agentMixing')} · ${name}` : name}
            description={isMixing ? t('bar.agentMixing') : undefined}
            pressed={isOpen(pane)}
            onClick={() => toggle(pane)}
            testId={`mixing-bar-pane-${pane}`}
          >
            <span className="relative">
              {t(`panes.${pane}`)}
              {isMixing && (
                <BarMark className="bg-fg" testId="mixing-agent-mark" />
              )}
            </span>
          </BarButton>
        )
      })}
    </div>
  )
}
