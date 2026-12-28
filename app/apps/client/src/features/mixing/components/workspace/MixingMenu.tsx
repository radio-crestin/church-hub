import { useNavigate } from '@tanstack/react-router'
import {
  AudioLines,
  ClipboardPaste,
  Cog,
  Copy,
  Ellipsis,
  PanelsTopLeft,
  Plus,
  Radio,
  Redo2,
  Settings,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useEditLayoutAction } from '~/features/workspace'
import { useIsPhone } from '~/hooks/useIsPhone'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { BarMark } from './BarMark'
import { BAR_PANES, PANE_ICONS, PANES } from './barIcons'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { useRowHasAddInput } from '../../mixers/virtual/hooks/useRowHasAddInput'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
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
  /** What the control bar or the mixer's own shows itself; not given on a phone, where it is all here. */
  inBar?: {
    history: boolean
    clipboard: boolean
    panes: boolean
  }
  /** On a virtual mixer's desk: opens what sets it up. */
  onVirtualDialog?: (dialog: VirtualMixerDialog) => void
  /** A phone: opens the list that arranges Mixer's tabs. */
  onArrangeTabs?: () => void
}

/**
 * What is needed now and then in Mixing, in one menu, each by its name:
 * what sets up the virtual mixer shown, Monitor audio, the panels and their
 * places, and what the control bar has no room for (Undo and Redo, Copy and
 * Paste, the agent at work).
 * Narrower, where the panes are tabs, which tabs there are.
 */
export function MixingMenu({
  showsStrips,
  isWide,
  hiddenPanes,
  inBar,
  onVirtualDialog,
  onArrangeTabs,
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
  const { canControl } = useMixingConsole()
  const rowHasAddInput = useRowHasAddInput()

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
  if (onVirtualDialog) {
    items.unshift(
      {
        id: 'output',
        label: t('broadcast.output.title'),
        description: t('virtual.controls.output'),
        icon: <Radio strokeWidth={1.5} />,
        onSelect: () => onVirtualDialog('output'),
        testId: 'broadcast-open-output',
      },
      {
        id: 'virtual-settings',
        label: t('virtual.settings.title'),
        description: t('virtual.controls.settings'),
        icon: <Settings strokeWidth={1.5} />,
        onSelect: () =>
          void (
            mixer &&
            navigate({
              to: '/settings/mixing/devices/$mixerId',
              params: { mixerId: mixer.id },
            })
          ),
        testId: 'virtual-mixer-open-settings',
      },
    )
    if (!rowHasAddInput && canControl) {
      items.unshift({
        id: 'inputs',
        label: t('virtual.add.open'),
        description: t('virtual.controls.inputs'),
        icon: <Plus strokeWidth={1.5} />,
        onSelect: () => onVirtualDialog('inputs'),
        testId: 'virtual-add-inputs-open',
      })
    }
  }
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
  // Else a mark on its panel in the bar.
  if (agentIsMixing && !inBar?.panes) {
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
      ? (inBar?.panes && BAR_PANES.includes(pane)) || hiddenPanes?.has(pane)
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
  if (onArrangeTabs) {
    items.push({
      id: 'tabs',
      label: t('tabs.arrange'),
      icon: <PanelsTopLeft strokeWidth={1.5} />,
      onSelect: onArrangeTabs,
      testId: 'mixing-arrange-tabs',
    })
  }

  return (
    <>
      <ActionMenu
        items={items}
        label={isPhone ? t('common:actionsMenu.trigger') : t('bar.more')}
        testId="mixing-actions-menu"
      >
        {!isPhone && (
          <>
            <Ellipsis
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4"
            />
            <span className="relative">
              {t('bar.more')}
              {/* Where Agent, which has the dot, is in here. */}
              {isWide && agentIsMixing && !inBar?.panes && (
                <BarMark className="bg-fg" testId="mixing-agent-mark" />
              )}
            </span>
          </>
        )}
      </ActionMenu>
      {hasClipboard && dialog}
    </>
  )
}
