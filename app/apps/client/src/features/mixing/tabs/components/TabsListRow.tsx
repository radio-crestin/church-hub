import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import type { MixingView } from '../../types'
import { canHideTab } from '../utils/tabArrangement'

interface TabsListRowProps {
  view: MixingView
  isHidden: boolean
  onHiddenChange: (hidden: boolean) => void
  onOpenWindow?: () => void
}

const FOCUS =
  'rounded-lg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus'

export function TabsListRow({
  view,
  isHidden,
  onHiddenChange,
  onOpenWindow,
}: TabsListRowProps) {
  const { t } = useTranslation('mixing')
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: view })
  const name = t(`tabs.names.${view}`)

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-testid={`mixing-tabs-list-row-${view}`}
      // Dragged by any part of it; the keys only by its handle.
      {...listeners}
      className={`flex h-10 cursor-grab touch-none items-center gap-1 rounded-lg bg-panel pr-2 text-sm max-md:h-12 max-md:pr-0 pointer-coarse:h-12 ${
        isDragging ? 'relative z-10 shadow-popover' : ''
      }`}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        aria-label={t('tabs.drag', { tab: name })}
        data-testid={`mixing-tabs-list-drag-${view}`}
        className={`grid h-full w-8 shrink-0 cursor-grab place-items-center text-fg-hint hover:text-fg max-md:w-11 max-md:-ml-3 ${FOCUS}`}
      >
        <GripVertical
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4"
        />
      </button>
      <span className="min-w-0 flex-1 truncate font-medium text-fg">
        {name}
      </span>
      {onOpenWindow && (
        <button
          type="button"
          onClick={onOpenWindow}
          aria-label={t('tabs.openInWindow', { tab: name })}
          data-testid={`mixing-tabs-list-window-${view}`}
          className={`h-8 shrink-0 px-2 text-fg-label hover:bg-hover hover:text-fg pointer-coarse:h-11 ${FOCUS}`}
        >
          {t('tabs.newWindow')}
        </button>
      )}
      <span className="flex min-w-24 shrink-0 justify-end">
        {canHideTab(view) ? (
          <Switch
            checked={!isHidden}
            onCheckedChange={(isShown) => onHiddenChange(!isShown)}
            aria-label={t('tabs.show', { tab: name })}
            data-testid={`mixing-tabs-list-show-${view}`}
          />
        ) : (
          <span className="text-xs whitespace-nowrap text-fg-hint">
            {t('tabs.alwaysShown')}
          </span>
        )}
      </span>
    </li>
  )
}
