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
import { PANE_ICONS, PANES } from './barIcons'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { useMonitorModal } from '../../monitor/hooks/useMonitorModal'
import type { MixingPane } from '../../types'
import { useStripClipboard } from '../detail/copy-strip/useStripClipboard'

interface MixingMenuProps {
  /** The console's strips can be selected. */
  showsStrips: boolean
  /** A wide screen: the panes sit around the view, and can be arranged. */
  isWide: boolean
  /** The panes this view has no use for, on a wide screen. */
  hiddenPanes?: ReadonlySet<MixingPane>
  /** What the control bar shows itself, by name; not given on a phone, where it is all here. */
  inBar?: {
    history: boolean
    clipboard: boolean
    panes: boolean
    agent: boolean
  }
}

/**
 * What is needed now and then in Mixing, in one menu, each by its name:
 * Monitor audio, the panels' places, and what the control bar has no room
 * for (undo and redo, Copy and Paste, the panels' names, the agent at work).
 * Narrower, where the panes are tabs, which tabs there are.
 */
export function MixingMenu({
  showsStrips,
  isWide,
  hiddenPanes,
  inBar,
}: MixingMenuProps) {
  const { t } = useTranslation(['mixing', 'common'])
  const navigate = useNavigate()
  const { openMonitor } = useMonitorModal()
  const isPhone = useIsPhone()
  const agentIsMixing = useAgentIsMixing()
  const { undo, redo } = useUndoRedoActions()
  const { copy, paste, dialog } = useStripClipboard()
  const { layout, toggle } = useMixingPanes()
  const editLayout = useEditLayoutAction('mixing')
  const { mixer } = useOpenMixer()

  const hasClipboard = showsStrips && !inBar?.clipboard

  const items: ActionMenuItem[] = [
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
  if (hasClipboard) {
    items.unshift(
      {
        id: 'copy',
        label: t('detail.copy.copy'),
        description: copy.info,
        icon: <Copy strokeWidth={1.5} />,
        disabled: copy.disabled,
        onSelect: copy.run,
        testId: 'mixing-menu-copy',
      },
      {
        id: 'paste',
        label: t('detail.copy.paste'),
        description: paste.info,
        icon: <ClipboardPaste strokeWidth={1.5} />,
        disabled: paste.disabled,
        onSelect: paste.run,
        testId: 'mixing-menu-paste',
      },
    )
  }
  if (!inBar?.history) {
    items.unshift(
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
    )
  }
  if (agentIsMixing && !inBar?.agent) {
    items.unshift({
      id: 'agent-activity',
      label: t('bar.agentMixing'),
      icon: <Sparkles strokeWidth={1.5} />,
      onSelect: () => toggle('agent', true),
      testId: 'mixing-agent-activity',
    })
  }
  for (const pane of PANES) {
    const isLeftOut = isWide
      ? inBar?.panes || hiddenPanes?.has(pane)
      : // The virtual mixer has its strips' effects on its own desk.
        pane === 'detail' && mixer?.kind === 'virtual'
    if (isLeftOut) continue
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
  if (isWide) items.push(editLayout)

  return (
    <>
      <ActionMenu
        items={items}
        label={isPhone ? t('common:actionsMenu.trigger') : t('bar.more')}
        showsLabel={!isPhone}
        testId="mixing-actions-menu"
      />
      {hasClipboard && dialog}
    </>
  )
}
