import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import {
  SIDEBAR_COLLAPSE_BELOW,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from './use-sidebar-width'

/** How far an arrow key moves the edge. */
const KEY_STEP = 16

interface SidebarResizeHandleProps {
  sidebarRef: RefObject<HTMLElement | null>
  isCollapsed: boolean
  /** The width dragged to, null while it fits its names. */
  width: number | null
  onResize: (width: number) => void
  onCollapsedChange: (collapsed: boolean) => void
  onReset: () => void
  onDraggingChange: (dragging: boolean) => void
}

/**
 * The sidebar's right edge, dragged (or moved with the arrow keys) to set
 * its width. Narrower than its names allow, it collapses to its icons; a
 * double click goes back to the width that fits them. Desktop only.
 */
export function SidebarResizeHandle({
  sidebarRef,
  isCollapsed,
  width,
  onResize,
  onCollapsedChange,
  onReset,
  onDraggingChange,
}: SidebarResizeHandleProps) {
  const { t } = useTranslation('sidebar')
  const [dragging, setDragging] = useState(false)

  const moveTo = (next: number) => {
    const collapse = next < SIDEBAR_COLLAPSE_BELOW
    onCollapsedChange(collapse)
    if (!collapse) onResize(next)
  }

  const widthAt = (clientX: number) =>
    clientX - (sidebarRef.current?.getBoundingClientRect().left ?? 0)

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    onDraggingChange(true)
  }
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging) moveTo(widthAt(event.clientX))
  }
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    setDragging(false)
    onDraggingChange(false)
  }

  const moveWithKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight'
        ? KEY_STEP
        : event.key === 'ArrowLeft'
          ? -KEY_STEP
          : 0
    if (!step) return
    event.preventDefault()
    // From the width set, not the one measured: the sidebar may still be
    // animating towards it after the previous key.
    const current =
      width ?? sidebarRef.current?.offsetWidth ?? SIDEBAR_MIN_WIDTH
    if (isCollapsed) {
      if (step > 0) moveTo(SIDEBAR_MIN_WIDTH)
      return
    }
    // A step below the narrowest readable width collapses it.
    moveTo(
      current + step < SIDEBAR_MIN_WIDTH
        ? SIDEBAR_COLLAPSE_BELOW - 1
        : current + step,
    )
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('actions.resize')}
      aria-valuemin={SIDEBAR_MIN_WIDTH}
      aria-valuemax={SIDEBAR_MAX_WIDTH}
      aria-valuenow={isCollapsed ? undefined : (width ?? undefined)}
      tabIndex={0}
      data-testid="sidebar-resize-handle"
      data-dragging={dragging || undefined}
      onPointerDown={startDrag}
      onPointerMove={drag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={moveWithKeys}
      className="group/resize absolute inset-y-0 -right-1 z-10 hidden w-2 cursor-col-resize touch-none select-none focus-visible:outline-none md:block"
    >
      <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors group-hover/resize:bg-line-strong group-focus-visible/resize:bg-focus group-data-[dragging=true]/resize:bg-focus" />
    </div>
  )
}
