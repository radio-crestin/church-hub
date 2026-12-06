import { Fragment, forwardRef, useLayoutEffect, useRef, useState } from 'react'

import { ContextMenuRow } from './ContextMenuRow'
import type { ContextMenuItem } from './contextMenuTypes'
import type { MenuPlacement } from './placeMenu'

interface ContextMenuPanelProps {
  items: ContextMenuItem[]
  label: string
  activeIndex: number
  /** The row whose submenu is open beside this panel, if any. */
  openSubmenuIndex: number
  /** Where the panel goes once its size is known. */
  place: (size: { width: number; height: number }) => MenuPlacement
  rowRef: (index: number, element: HTMLButtonElement | null) => void
  onActivate: (index: number) => void
  onHover: (index: number) => void
  onPanelEnter: () => void
  testId?: string
}

/**
 * One level of a context menu. It renders hidden first, measures itself, then
 * moves into place, so it never flashes partly off screen.
 */
export const ContextMenuPanel = forwardRef<
  HTMLDivElement,
  ContextMenuPanelProps
>(function ContextMenuPanel(
  {
    items,
    label,
    activeIndex,
    openSubmenuIndex,
    place,
    rowRef,
    onActivate,
    onHover,
    onPanelEnter,
    testId,
  },
  ref,
) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [placement, setPlacement] = useState<MenuPlacement | null>(null)

  // Placed once, when it opens: the menu belongs to the spot it was opened at.
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    setPlacement(
      place({ width: panel.offsetWidth, height: panel.scrollHeight }),
    )
  }, [])

  return (
    <div
      ref={(element) => {
        panelRef.current = element
        if (typeof ref === 'function') ref(element)
        else if (ref) ref.current = element
      }}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      data-testid={testId}
      onMouseEnter={onPanelEnter}
      onContextMenu={(event) => event.preventDefault()}
      className="fixed z-[60] min-w-52 max-w-[min(calc(100vw-1rem),320px)] overflow-y-auto scrollbar-thin rounded-[10px] border border-line bg-panel p-1 shadow-popover outline-none"
      style={{
        top: placement?.top ?? 0,
        left: placement?.left ?? 0,
        maxHeight: placement?.maxHeight,
        // Unplaced it is see-through, not hidden, so it can already take focus.
        opacity: placement ? 1 : 0,
        pointerEvents: placement ? undefined : 'none',
      }}
    >
      {items.map((item, index) => (
        <Fragment key={item.id}>
          {item.separatorBefore && index > 0 && (
            <div role="separator" className="mx-1 my-1 h-px bg-line" />
          )}
          <ContextMenuRow
            ref={(element) => rowRef(index, element)}
            item={item}
            isActive={index === activeIndex}
            isSubmenuOpen={index === openSubmenuIndex}
            onActivate={() => onActivate(index)}
            onHover={() => onHover(index)}
          />
        </Fragment>
      ))}
    </div>
  )
})
