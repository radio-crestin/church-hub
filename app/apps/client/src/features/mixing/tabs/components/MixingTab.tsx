import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import type { MixingView } from '../../types'

interface MixingTabProps {
  view: MixingView
  /** Its place in the row: the number key that opens it. */
  shortcut: number
  isCurrent: boolean
  onOpen: () => void
  /** A middle click, as on a link; none where there are no windows. */
  onOpenWindow?: () => void
  /** Opens its right-click menu. */
  menuTriggerProps: HTMLAttributes<HTMLElement>
}

export function MixingTab({
  view,
  shortcut,
  isCurrent,
  onOpen,
  onOpenWindow,
  menuTriggerProps,
}: MixingTabProps) {
  const { t } = useTranslation('mixing')
  const { listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: view })
  const name = t(`tabs.names.${view}`)

  return (
    <button
      ref={setNodeRef}
      type="button"
      role="tab"
      id={`mixing-tab-${view}`}
      aria-selected={isCurrent}
      aria-controls="mixing-view-panel"
      aria-keyshortcuts={String(shortcut)}
      tabIndex={isCurrent ? 0 : -1}
      data-tooltip={t('tabs.shortcut', { tab: name, key: shortcut })}
      data-testid={`mixing-tab-${view}`}
      {...menuTriggerProps}
      {...listeners}
      onClick={onOpen}
      onAuxClick={(event) => {
        if (event.button === 1) onOpenWindow?.()
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`h-9 shrink-0 whitespace-nowrap select-none rounded-lg border px-3.5 text-sm font-medium [-webkit-touch-callout:none] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:h-11 max-md:flex-auto pointer-coarse:h-11 ${
        isCurrent
          ? 'border-line bg-panel text-fg'
          : 'border-transparent text-fg-label hover:bg-hover hover:text-fg'
      } ${isDragging ? 'relative z-10 cursor-grabbing bg-panel text-fg shadow-popover' : ''}`}
    >
      {name}
    </button>
  )
}
