import { useNavigate } from '@tanstack/react-router'
import {
  ClipboardPaste,
  Copy,
  FileSliders,
  Gauge,
  PanelsTopLeft,
  Plus,
  Radio,
  Redo2,
  Settings,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import type { ActionMenuItem } from '~/ui/menu'
import { BAR_PANES, PANE_ICONS } from './barIcons'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useMixerDialog } from '../../hooks/useMixerDialog'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { configurationName } from '../../mixers/utils/configurationName'
import { useRowHasAddInput } from '../../mixers/virtual/hooks/useRowHasAddInput'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import type { MixingView } from '../../types'
import type { BarArrangement } from '../../utils/arrangeBar'
import type { useStripClipboard } from '../detail/copy-strip/useStripClipboard'

export interface MixingMenuOptions {
  view: MixingView
  /** The console's strips can be selected. */
  showsStrips: boolean
  /** What the control bar shows itself; not given on a phone, where it is all here. */
  inBar?: BarArrangement
  /** On a virtual mixer's desk: opens what sets it up. */
  onVirtualDialog?: (dialog: VirtualMixerDialog) => void
  /** A phone: opens the list that arranges Mixer's tabs. */
  onArrangeTabs?: () => void
}

/** More's rows, in order: what the bar has no room for, the open mixer's own (configuration, inputs, output, meters), then settings and the tabs. */
export function useMixingMenuItems(
  {
    view,
    showsStrips,
    inBar,
    onVirtualDialog,
    onArrangeTabs,
  }: MixingMenuOptions,
  { copy, paste }: ReturnType<typeof useStripClipboard>,
): ActionMenuItem[] {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const agentIsMixing = useAgentIsMixing()
  const { undo, redo } = useUndoRedoActions()
  const { isOpen, toggle } = useMixingPanes()
  const { openDialog } = useMixerDialog()
  const { mixer } = useOpenMixer()
  const { status, isConnected, canControl } = useMixingConsole()
  const rowHasAddInput = useRowHasAddInput()

  const items: ActionMenuItem[] = []
  const isMixer = view === 'mixer'
  if (canControl && !inBar && view !== 'recordings') {
    items.push(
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
  if (showsStrips && !inBar?.clipboard) {
    items.push(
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
  // On a phone the agent is in the top bar.
  const panes = isMixer
    ? BAR_PANES.filter((pane) => !isPhone || pane !== 'agent')
    : view === 'agents'
      ? (['changes'] as const)
      : []
  for (const pane of panes) {
    if (inBar?.[pane]) continue
    const Icon = PANE_ICONS[pane]
    items.push({
      id: pane,
      label: t(`panes.${pane}`),
      description:
        pane === 'agent' && agentIsMixing ? t('bar.agentMixing') : undefined,
      icon: <Icon strokeWidth={1.5} />,
      active: isOpen(pane),
      onSelect: () => toggle(pane),
      testId: `mixing-pane-toggle-${pane}`,
    })
  }
  const configuration = mixer?.configurations.find(
    (c) => c.id === mixer.activeConfigId,
  )
  if (isMixer && !inBar?.configuration && configuration) {
    items.push({
      id: 'configuration',
      label: t('mixers.configuration'),
      description: configurationName(configuration, t),
      icon: <FileSliders strokeWidth={1.5} />,
      onSelect: () => openDialog('configuration'),
      testId: 'mixing-menu-configuration',
    })
  }
  if (onVirtualDialog) {
    if (!rowHasAddInput && canControl) {
      items.push({
        id: 'inputs',
        label: t('virtual.add.open'),
        description: t('virtual.controls.inputs'),
        icon: <Plus strokeWidth={1.5} />,
        onSelect: () => onVirtualDialog('inputs'),
        testId: 'virtual-add-inputs-open',
      })
    }
    items.push({
      id: 'output',
      label: t('broadcast.output.title'),
      description: t('virtual.controls.output'),
      icon: <Radio strokeWidth={1.5} />,
      onSelect: () => onVirtualDialog('output'),
      testId: 'broadcast-open-output',
    })
  }
  if (showsStrips && isConnected && status?.traits?.consoleMeters) {
    items.push({
      id: 'meters',
      label: t('bar.meters'),
      description: t(
        status.traits.family === 'wing'
          ? 'bar.metersAboutEffects'
          : 'bar.metersAbout',
      ),
      icon: <Gauge strokeWidth={1.5} />,
      onSelect: () => openDialog('meters'),
      testId: 'mixing-open-meters',
    })
  }
  if (isMixer && mixer) {
    items.push({
      id: 'mixer-settings',
      label: t('bar.mixerSettings', { name: mixerName(mixer, t) }),
      icon: <SlidersHorizontal strokeWidth={1.5} />,
      onSelect: () =>
        void navigate({
          to: '/settings/mixing/devices/$mixerId',
          params: { mixerId: mixer.id },
        }),
      testId: 'mixer-open-settings',
    })
  }
  items.push({
    id: 'settings',
    label: t('settings.open'),
    icon: <Settings strokeWidth={1.5} />,
    onSelect: () => void navigate({ to: '/settings/mixing' }),
    testId: 'mixing-open-settings',
  })
  if (onArrangeTabs) {
    items.push({
      id: 'tabs',
      label: t('tabs.arrange'),
      icon: <PanelsTopLeft strokeWidth={1.5} />,
      onSelect: onArrangeTabs,
      testId: 'mixing-arrange-tabs',
    })
  }
  return items
}
