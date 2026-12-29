import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  MouseSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  restrictToHorizontalAxis,
  restrictToParentElement,
} from '@dnd-kit/modifiers'
import {
  horizontalListSortingStrategy,
  SortableContext,
} from '@dnd-kit/sortable'
import { type KeyboardEvent, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useContextMenu } from '~/ui/menu'
import { revealInRow } from '~/ui/scroll/revealInRow'
import { MixingTab } from './MixingTab'
import { TabsPicker } from './TabsPicker'
import type { MixingView } from '../../types'
import type { MixingTabsState } from '../hooks/useMixingTabs'
import { useTabMenu } from '../hooks/useTabMenu'

interface MixingTabsProps {
  tabs: MixingTabsState
  /** A phone: the list that arranges them is in the page's ⋮ menu. */
  isPhone: boolean
}

/**
 * Mixer's pages, as tabs at its top. A mouse drags one to another place; its
 * right-click menu (a long press, the Menu key) moves it, hides it or opens it
 * in a window of its own; the Tabs list at the end brings a hidden one back.
 * ← → go along them.
 */
export function MixingTabs({ tabs, isPhone }: MixingTabsProps) {
  const { t } = useTranslation('mixing')
  const { current, arrangement, windows, open, setHidden } = tabs
  const { shown, move } = arrangement
  const list = useRef<HTMLDivElement>(null)
  // A finger scrolls the row and holds a tab for its menu.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
  )
  const menu = useContextMenu('mixing-tab-menu')
  const menuOf = useTabMenu({
    arrangement,
    windows,
    onHide: (view) => setHidden(view, true),
  })
  // The open tab is in view in a row too narrow for all.
  useEffect(() => {
    const row = list.current
    const selected = row?.querySelector<HTMLElement>('[aria-selected=true]')
    if (row && selected) revealInRow(row, selected)
  }, [current, shown.length])

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id)
      move(active.id as MixingView, over.id as MixingView)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    // The arrows also move the mixer's strip selection (useWorkspaceShortcuts).
    event.stopPropagation()
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]'),
    ]
    const at = buttons.indexOf(event.target as HTMLElement)
    buttons[(at + step + buttons.length) % buttons.length]?.focus()
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToHorizontalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={shown} strategy={horizontalListSortingStrategy}>
          <div
            ref={list}
            role="tablist"
            aria-label={t('tabs.label')}
            onKeyDown={onKeyDown}
            data-testid="mixing-tabs"
            className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]"
          >
            {shown.map((view, index) => (
              <MixingTab
                key={view}
                view={view}
                shortcut={index + 1}
                isCurrent={view === current}
                onOpen={() => open(view)}
                onOpenWindow={
                  windows.canOpen ? () => void windows.open(view) : undefined
                }
                menuTriggerProps={menu.triggerProps(() => menuOf(view))}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {!isPhone && <TabsPicker tabs={tabs} />}
      {menu.element}
    </div>
  )
}
