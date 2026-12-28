import { useNavigate } from '@tanstack/react-router'
import {
  AudioLines,
  ClipboardPaste,
  Cog,
  Copy,
  Redo2,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useEditLayoutAction } from '~/features/workspace'
import { useIsPhone } from '~/hooks/useIsPhone'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { PANE_ICONS, PANES, SECTION_ICONS } from './barIcons'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { useMonitorModal } from '../../monitor/hooks/useMonitorModal'
import { BAR_SECTIONS, barSectionsSetting } from '../../utils/mixingSettings'
import { useStripClipboard } from '../detail/copy-strip/useStripClipboard'

interface MixingMenuProps {
  /** The console's desk is shown: its mute groups and Spill can be hidden. */
  showsDesk: boolean
  /** The console's strips can be selected. */
  showsStrips: boolean
  /** A wide screen: the panes sit around the view, each opened from its edge, and can be arranged. */
  isWide: boolean
}

/**
 * What is needed now and then in Mixing, in one menu, each by its name: undo
 * and redo (with Changes closed too), Monitor audio, what the bar shows and
 * the panels' places. Narrower, where the panes are tabs, which tabs there
 * are; on a phone, the agent at work, and Copy and Paste.
 */
export function MixingMenu({
  showsDesk,
  showsStrips,
  isWide,
}: MixingMenuProps) {
  const { t } = useTranslation(['mixing', 'common'])
  const navigate = useNavigate()
  const { openMonitor } = useMonitorModal()
  const isPhone = useIsPhone()
  const agentIsMixing = useAgentIsMixing()
  const { undo, redo } = useUndoRedoActions()
  const { copy, paste, dialog } = useStripClipboard()
  const { layout, toggle } = useMixingPanes()
  const [shown, setShown] = usePersistedStore(barSectionsSetting)
  const editLayout = useEditLayoutAction('mixing')
  const { mixer } = useOpenMixer()

  const items: ActionMenuItem[] = [
    {
      id: 'undo',
      label: undo.label,
      icon: <Undo2 strokeWidth={1.5} />,
      disabled: undo.disabled,
      onSelect: undo.run,
      testId: 'mixing-menu-undo',
    },
    {
      id: 'redo',
      label: redo.label,
      icon: <Redo2 strokeWidth={1.5} />,
      disabled: redo.disabled,
      onSelect: redo.run,
      testId: 'mixing-menu-redo',
    },
    {
      id: 'monitor',
      label: t('monitor.title'),
      description: t('monitor.intro'),
      icon: <AudioLines strokeWidth={1.5} />,
      onSelect: openMonitor,
      testId: 'mixing-open-monitor',
    },
    {
      id: 'settings',
      label: t('settings.open'),
      icon: <Cog strokeWidth={1.5} />,
      onSelect: () => void navigate({ to: '/settings/mixing' }),
      testId: 'mixing-open-settings',
    },
  ]
  // On a computer they are in the bar.
  if (isPhone && showsStrips) {
    items.splice(
      2,
      0,
      {
        id: 'copy',
        label: t('detail.copy.copy'),
        description: copy.info,
        icon: <Copy strokeWidth={1.5} />,
        disabled: copy.disabled,
        onSelect: copy.run,
        testId: 'mixing-copy',
      },
      {
        id: 'paste',
        label: t('detail.copy.paste'),
        description: paste.info,
        icon: <ClipboardPaste strokeWidth={1.5} />,
        disabled: paste.disabled,
        onSelect: paste.run,
        testId: 'mixing-paste',
      },
    )
  }
  if (isPhone && agentIsMixing) {
    items.unshift({
      id: 'agent-activity',
      label: t('bar.agentMixing'),
      icon: <Sparkles strokeWidth={1.5} />,
      onSelect: () => toggle('agent', true),
      testId: 'mixing-agent-activity',
    })
  }
  if (showsDesk) {
    for (const section of BAR_SECTIONS) {
      const Icon = SECTION_ICONS[section]
      items.push({
        id: section,
        label: t(`mixer.${section}.label`),
        icon: <Icon strokeWidth={1.5} />,
        active: shown[section],
        onSelect: () => setShown({ ...shown, [section]: !shown[section] }),
        testId: `mixing-bar-toggle-${section}`,
      })
    }
  }
  if (isWide) {
    items.push(editLayout)
  } else {
    for (const pane of PANES) {
      // The virtual mixer has its strips' effects on its own desk.
      if (pane === 'detail' && mixer?.kind === 'virtual') continue
      const Icon = PANE_ICONS[pane]
      items.push({
        id: pane,
        label: t(`panes.${pane}`),
        icon: <Icon strokeWidth={1.5} />,
        active: layout[pane],
        onSelect: () => toggle(pane, !layout[pane]),
        testId: `mixing-pane-toggle-${pane}`,
      })
    }
  }

  return (
    <>
      <ActionMenu
        items={items}
        label={isPhone ? t('common:actionsMenu.trigger') : t('bar.more')}
        showsLabel={!isPhone}
        testId="mixing-actions-menu"
      />
      {isPhone && dialog}
    </>
  )
}
