import { useNavigate } from '@tanstack/react-router'
import { AudioLines, Cog, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { PANE_ICONS, PANES, SECTION_ICONS } from './barIcons'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import type { MixingPane, MixingView } from '../../types'
import { BAR_SECTIONS, barSectionsSetting } from '../../utils/mixingSettings'

interface MixingPhoneMenuProps {
  view: MixingView
  layout: PaneLayout
  onTogglePane: (pane: MixingPane, open?: boolean) => void
}

/**
 * What the Mixer's control bar holds on a computer and a phone's top bar has
 * no room for: the agent at work, Monitor audio, what to show or hide, and Mixing's settings.
 */
export function MixingPhoneMenu({
  view,
  layout,
  onTogglePane,
}: MixingPhoneMenuProps) {
  const { t } = useTranslation(['mixing', 'common'])
  const navigate = useNavigate()
  const agentIsMixing = useAgentIsMixing()
  const [shown, setShown] = usePersistedStore(barSectionsSetting)

  const sectionItems = BAR_SECTIONS.map((section): ActionMenuItem => {
    const Icon = SECTION_ICONS[section]
    return {
      id: section,
      label: t(`mixer.${section}.label`),
      icon: <Icon strokeWidth={1.5} />,
      active: shown[section],
      onSelect: () => setShown({ ...shown, [section]: !shown[section] }),
      testId: `mixing-bar-toggle-${section}`,
    }
  })
  const paneItems = PANES.map((pane): ActionMenuItem => {
    const Icon = PANE_ICONS[pane]
    return {
      id: pane,
      label: t(`panes.${pane}`),
      icon: <Icon strokeWidth={1.5} />,
      active: layout[pane],
      onSelect: () => onTogglePane(pane, !layout[pane]),
      testId: `mixing-pane-toggle-${pane}`,
    }
  })

  return (
    <ActionMenu
      items={[
        ...(agentIsMixing
          ? [
              {
                id: 'agent-activity',
                label: t('bar.agentMixing'),
                icon: <Sparkles strokeWidth={1.5} />,
                onSelect: () => onTogglePane('agent', true),
                testId: 'mixing-agent-activity',
              },
            ]
          : []),
        {
          id: 'monitor',
          label: t('monitor.title'),
          description: t('monitor.intro'),
          icon: <AudioLines strokeWidth={1.5} />,
          onSelect: () => void navigate({ to: '/mixing/monitor' }),
          testId: 'mixing-open-monitor',
        },
        ...(view === 'mixer' ? sectionItems : []),
        ...paneItems,
        {
          id: 'settings',
          label: t('settings.open'),
          icon: <Cog strokeWidth={1.5} />,
          onSelect: () => void navigate({ to: '/settings/mixing' }),
          testId: 'mixing-open-settings',
        },
      ]}
      label={t('common:actionsMenu.trigger')}
      testId="mixing-actions-menu"
    />
  )
}
