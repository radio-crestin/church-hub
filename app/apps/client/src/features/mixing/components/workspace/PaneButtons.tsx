import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarButton } from './BarButton'
import { BarMark } from './BarMark'
import { PANES } from './barIcons'
import { PANE_KEYS } from './paneKeys'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import type { MixingPane } from '../../types'

interface PaneButtonsProps {
  /** Those this view has no use for. */
  hidden: ReadonlySet<MixingPane>
  /** An agent is mixing, and the bar has no room to say it in words: a mark on Agent. */
  marksAgent: boolean
}

/** The panels beside the view by name, in the control bar: grey while open, a press opens or closes one. */
export function PaneButtons({ hidden, marksAgent }: PaneButtonsProps) {
  const { t } = useTranslation('mixing')
  const { layout, toggle } = useMixingPanes()
  return (
    <div
      role="group"
      aria-label={t('panes.label')}
      data-testid="mixing-pane-buttons"
      className="flex shrink-0 gap-0.5"
    >
      {PANES.filter((pane) => !hidden.has(pane)).map((pane) => {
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
            tooltip={isMixing ? `${t('bar.agentMixing')} · ${name}` : name}
            description={isMixing ? t('bar.agentMixing') : undefined}
            pressed={layout[pane]}
            onClick={() => toggle(pane)}
            testId={`mixing-pane-button-${pane}`}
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
