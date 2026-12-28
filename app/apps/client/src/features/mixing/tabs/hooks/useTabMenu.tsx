import { AppWindow, ArrowLeft, ArrowRight, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ContextMenuContent, ContextMenuItem } from '~/ui/menu'
import type { TabArrangementState } from './useTabArrangement'
import type { TabWindows } from './useTabWindows'
import type { MixingView } from '../../types'
import { canHideTab } from '../utils/tabArrangement'

interface TabMenuOptions {
  arrangement: TabArrangementState
  windows: TabWindows
  onHide: (view: MixingView) => void
}

/** A tab's right-click menu (a long press on a phone, the Menu key): its own window, its place in the row, and Hide. */
export function useTabMenu({ arrangement, windows, onHide }: TabMenuOptions) {
  const { t } = useTranslation('mixing')
  const { shown, move } = arrangement

  return (view: MixingView): ContextMenuContent => {
    const at = shown.indexOf(view)
    const before = shown[at - 1]
    const after = shown[at + 1]
    const items: ContextMenuItem[] = []
    if (windows.canOpen) {
      items.push({
        id: 'open-in-window',
        label: t('tabs.openInNewWindow'),
        icon: <AppWindow strokeWidth={1.5} />,
        onSelect: () => void windows.open(view),
        testId: 'mixing-tab-menu-window',
      })
    }
    if (windows.canChooseAlways) {
      const isAlways = windows.isAlways(view)
      items.push({
        id: 'always-in-window',
        label: t('tabs.alwaysInNewWindow'),
        checked: isAlways,
        toggle: true,
        onSelect: () => windows.setAlways(view, !isAlways),
        testId: 'mixing-tab-menu-always',
      })
    }
    items.push(
      {
        id: 'move-left',
        label: t('tabs.moveLeft'),
        icon: <ArrowLeft strokeWidth={1.5} />,
        disabled: !before,
        onSelect: () => before && move(view, before),
        separatorBefore: items.length > 0,
        testId: 'mixing-tab-menu-left',
      },
      {
        id: 'move-right',
        label: t('tabs.moveRight'),
        icon: <ArrowRight strokeWidth={1.5} />,
        disabled: !after,
        onSelect: () => after && move(view, after),
        testId: 'mixing-tab-menu-right',
      },
    )
    if (canHideTab(view)) {
      items.push({
        id: 'hide',
        label: t('tabs.hide'),
        icon: <EyeOff strokeWidth={1.5} />,
        onSelect: () => onHide(view),
        separatorBefore: true,
        testId: 'mixing-tab-menu-hide',
      })
    }
    return { label: t(`tabs.names.${view}`), items }
  }
}
