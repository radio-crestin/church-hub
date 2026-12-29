import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarButton } from './BarButton'
import { BarMark } from './BarMark'
import { type BarPane, PANE_ICONS } from './barIcons'
import { PANE_KEYS } from './paneKeys'
import { useMixingPanes } from '../../hooks/useMixingPanes'

interface PaneButtonProps {
  pane: BarPane
  /** An agent is mixing: a mark on Agent. */
  isMixing?: boolean
}

/** A panel at the right of the faders, by its name in the control bar: grey while open, a press opens or closes it. */
export function PaneButton({ pane, isMixing = false }: PaneButtonProps) {
  const { t } = useTranslation('mixing')
  const { isOpen, toggle } = useMixingPanes()
  const name = t('bar.pane', {
    pane: t(`panes.${pane}`),
    key: formatShortcutForDisplay(
      `CommandOrControl+Alt+${PANE_KEYS[pane].toUpperCase()}`,
    ),
  })
  return (
    <BarButton
      icon={PANE_ICONS[pane]}
      tooltip={isMixing ? `${t('bar.agentMixing')} · ${name}` : name}
      description={isMixing ? t('bar.agentMixing') : undefined}
      pressed={isOpen(pane)}
      onClick={() => toggle(pane)}
      testId={`mixing-bar-pane-${pane}`}
    >
      <span className="relative">
        {t(`panes.${pane}`)}
        {isMixing && <BarMark className="bg-fg" testId="mixing-agent-mark" />}
      </span>
    </BarButton>
  )
}
