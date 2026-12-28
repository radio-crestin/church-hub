import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  restrictToParentElement,
  restrictToVerticalAxis,
} from '@dnd-kit/modifiers'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { TabsListRow } from './TabsListRow'
import type { MixingView } from '../../types'
import type { MixingTabsState } from '../hooks/useMixingTabs'

interface TabsListProps {
  tabs: MixingTabsState
  /** A tab went to a window of its own: the list has nothing more to show. */
  onOpenedWindow: () => void
}

/** Every tab, the hidden ones too: a row moves dragged by a mouse or a finger, or from its handle with Space and the arrows, shows or hides the tab, and opens it in its own window. */
export function TabsList({ tabs, onOpenedWindow }: TabsListProps) {
  const { t } = useTranslation('mixing')
  const { arrangement, windows, setHidden } = tabs
  const { all, isHidden, isFirst, move, reset } = arrangement
  const sensors = useSensors(
    // A press on a row's buttons is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id)
      move(active.id as MixingView, over.id as MixingView)
  }

  return (
    <>
      <p className="px-2 pb-1 text-xs text-fg-hint max-md:px-0">
        {t('tabs.dragHint')}
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={all} strategy={verticalListSortingStrategy}>
          <ul>
            {all.map((view) => (
              <TabsListRow
                key={view}
                view={view}
                isHidden={isHidden(view)}
                onHiddenChange={(hidden) => setHidden(view, hidden)}
                onOpenWindow={
                  windows.canOpen
                    ? () => {
                        void windows.open(view)
                        onOpenedWindow()
                      }
                    : undefined
                }
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div className="mt-1 border-t border-line pt-1">
        <button
          type="button"
          onClick={reset}
          disabled={isFirst}
          data-testid="mixing-tabs-reset"
          className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent max-md:h-11 max-md:px-0 pointer-coarse:h-11"
        >
          <Undo2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          {t('tabs.reset')}
        </button>
      </div>
    </>
  )
}
