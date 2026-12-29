import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { PageHeader } from '~/ui/page'
import { BarMark } from './BarMark'
import { PANE_ICONS } from './barIcons'
import { ListenBarButton } from './ListenBarButton'
import { MixingMenu } from './MixingMenu'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import { useOpenMixerName } from '../../mixers/hooks/useOpenMixerName'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
import type { MixingView } from '../../types'

interface MixingPhoneHeaderProps {
  view: MixingView
  showsStrips: boolean
  onVirtualDialog?: (dialog: VirtualMixerDialog) => void
  /** Opens the list that arranges the tabs; none in a tab's own window. */
  onArrangeTabs?: () => void
}

/**
 * Mixer's top bar on a phone. Over the faders: the mixer they belong to and,
 * under its name, who hears it, tapped to choose another; Listen and the
 * agent. On Agents: the guides. The rest is under ⋮.
 */
export function MixingPhoneHeader({
  view,
  showsStrips,
  onVirtualDialog,
  onArrangeTabs,
}: MixingPhoneHeaderProps) {
  const { t } = useTranslation('mixing')
  const { toggle } = useMixingPanes()
  const agentIsMixing = useAgentIsMixing()
  const mixerName = useOpenMixerName()
  const pane =
    view === 'mixer' ? 'agent' : view === 'agents' ? 'guides' : undefined
  const Icon = pane && PANE_ICONS[pane]
  const isMixing = pane === 'agent' && agentIsMixing
  return (
    <PageHeader
      title={(view === 'mixer' && mixerName) || t('title')}
      meta={view === 'mixer' && <MixerPicker />}
      actions={
        <>
          {view === 'mixer' && <ListenBarButton inTopBar />}
          {Icon && (
            <HeaderIconButton
              label={
                isMixing
                  ? `${t(`panes.${pane}`)} · ${t('bar.agentMixing')}`
                  : t(`panes.${pane}`)
              }
              onClick={() => toggle(pane, true)}
              data-testid={`mixing-bar-pane-${pane}`}
            >
              <span className="relative">
                <Icon strokeWidth={1.5} className="h-5 w-5" />
                {isMixing && (
                  <BarMark className="bg-fg" testId="mixing-agent-mark" />
                )}
              </span>
            </HeaderIconButton>
          )}
          <MixingMenu
            view={view}
            showsStrips={showsStrips}
            onVirtualDialog={onVirtualDialog}
            onArrangeTabs={onArrangeTabs}
          />
        </>
      }
    />
  )
}
