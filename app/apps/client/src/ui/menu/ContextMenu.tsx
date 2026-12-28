import { useCallback, useEffect, useRef, useState } from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { ContextMenuPanel } from './ContextMenuPanel'
import type { ContextMenuItem, MenuPoint } from './contextMenuTypes'
import { placeMenuAtPoint, placeSubmenu } from './placeMenu'

interface ContextMenuProps {
  items: ContextMenuItem[]
  point: MenuPoint
  /** Accessible name of the menu, e.g. the song's title. */
  label: string
  /** Opened from the keyboard: the first row takes focus straight away. */
  focusFirst: boolean
  /** `restoreFocus` is false when a click elsewhere closed it. */
  onClose: (restoreFocus: boolean) => void
  testId?: string
}

/** Wait before a hovered row closes an open submenu, so a diagonal move reaches it. */
const SUBMENU_HOVER_DELAY_MS = 150

const NAVIGATION_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'Enter',
  ' ',
  'Escape',
  'Tab',
])

function firstEnabled(items: ContextMenuItem[], from = 0, step = 1): number {
  for (let i = 0; i < items.length; i++) {
    const index = (from + step * i + items.length * 2) % items.length
    if (!items[index].disabled) return index
  }
  return -1
}

/** The rows shown at each open level, following the chain of open submenus. */
function itemsAtLevel(
  items: ContextMenuItem[],
  path: number[],
  level: number,
): ContextMenuItem[] {
  let current = items
  for (let i = 0; i < level; i++) current = current[path[i]]?.submenu ?? []
  return current
}

/**
 * A menu opened at a point, with submenus. `path` holds the active row of
 * every open level: each entry but the last is a row whose submenu is open,
 * the last is the row in focus in the deepest panel (-1: none yet).
 *
 * While it is open it owns the navigation keys, ahead of the pages' own arrow
 * and Escape shortcuts, and it closes on a click elsewhere, a scroll or a
 * resize. Only a scroll the operator makes counts: a list that scrolls itself
 * (the Bible reader following the verse) leaves the menu open.
 */
export function ContextMenu({
  items,
  point,
  label,
  focusFirst,
  onClose,
  testId,
}: ContextMenuProps) {
  const [path, setPath] = useState<number[]>(() => [
    focusFirst ? firstEnabled(items) : -1,
  ])
  const panelRefs = useRef<(HTMLDivElement | null)[]>([])
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const deepest = path.length - 1
  const deepestItems = itemsAtLevel(items, path, deepest)

  const isInsideMenu = useCallback(
    (target: EventTarget | null) =>
      target instanceof Node &&
      panelRefs.current.some((panel) => panel?.contains(target)),
    [],
  )

  const select = useCallback(
    (item: ContextMenuItem) => {
      onClose(true)
      item.onSelect?.()
    },
    [onClose],
  )

  /** Enter, Space, a click or a tap on a row: open its submenu or run it. */
  const activate = useCallback(
    (level: number, index: number, fromKeyboard: boolean) => {
      const item = itemsAtLevel(items, path, level)[index]
      if (!item || item.disabled) return
      if (item.submenu) {
        const submenuFocus = fromKeyboard ? firstEnabled(item.submenu) : -1
        setPath([...path.slice(0, level), index, submenuFocus])
        return
      }
      select(item)
    },
    [items, path, select],
  )

  const clearHoverTimer = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = null
  }

  const hover = (level: number, index: number) => {
    const item = itemsAtLevel(items, path, level)[index]
    const next = item.disabled
      ? [...path.slice(0, level), -1]
      : item.submenu
        ? [...path.slice(0, level), index, -1]
        : [...path.slice(0, level), index]
    clearHoverTimer()
    // Leaving an open submenu waits a moment, the way a pointer heading for
    // it crosses the rows in between.
    if (level < deepest && path[level] !== index) {
      hoverTimer.current = setTimeout(
        () => setPath(next),
        SUBMENU_HOVER_DELAY_MS,
      )
      return
    }
    setPath(next)
  }

  useEffect(() => clearHoverTimer, [])

  // Focus follows the active row; with none, the deepest panel holds it so the
  // keys still reach the menu.
  useEffect(() => {
    const active = path[deepest]
    const row = rowRefs.current.get(`${deepest}:${active}`)
    if (active >= 0 && row) row.focus({ preventScroll: false })
    else panelRefs.current[deepest]?.focus({ preventScroll: true })
  }, [path, deepest])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!NAVIGATION_KEYS.has(event.key)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      const active = path[deepest]
      const withActive = (index: number) => [...path.slice(0, -1), index]

      switch (event.key) {
        case 'ArrowDown':
          setPath(withActive(firstEnabled(deepestItems, active + 1)))
          break
        case 'ArrowUp':
          setPath(
            withActive(
              firstEnabled(
                deepestItems,
                active < 0 ? deepestItems.length - 1 : active - 1,
                -1,
              ),
            ),
          )
          break
        case 'Home':
          setPath(withActive(firstEnabled(deepestItems)))
          break
        case 'End':
          setPath(
            withActive(firstEnabled(deepestItems, deepestItems.length - 1, -1)),
          )
          break
        case 'ArrowRight':
          if (deepestItems[active]?.submenu) activate(deepest, active, true)
          break
        case 'Enter':
        case ' ':
          if (active >= 0) activate(deepest, active, true)
          break
        case 'ArrowLeft':
          if (deepest > 0) setPath(path.slice(0, -1))
          break
        case 'Escape':
          if (deepest > 0) setPath(path.slice(0, -1))
          else onClose(true)
          break
        case 'Tab':
          onClose(true)
          break
      }
    }

    function handlePointerDown(event: PointerEvent) {
      if (!isInsideMenu(event.target)) onClose(false)
    }

    function handleUserScroll(event: Event) {
      if (!isInsideMenu(event.target)) onClose(false)
    }

    function handleResize() {
      onClose(false)
    }

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('wheel', handleUserScroll, {
      capture: true,
      passive: true,
    })
    window.addEventListener('touchmove', handleUserScroll, {
      capture: true,
      passive: true,
    })
    window.addEventListener('resize', handleResize)
    window.addEventListener('blur', handleResize)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('wheel', handleUserScroll, true)
      window.removeEventListener('touchmove', handleUserScroll, true)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('blur', handleResize)
    }
  }, [path, deepest, deepestItems, activate, onClose, isInsideMenu])

  const viewport = () => ({
    width: window.innerWidth,
    height: window.innerHeight,
  })

  const placeLevel =
    (level: number) => (size: { width: number; height: number }) => {
      if (level === 0) return placeMenuAtPoint(point, size, viewport())
      const parentRow = rowRefs.current.get(`${level - 1}:${path[level - 1]}`)
      const rect = parentRow?.getBoundingClientRect() ?? {
        top: point.y,
        bottom: point.y,
        left: point.x,
        right: point.x,
      }
      return placeSubmenu(rect, size, viewport())
    }

  const panels = path.map((active, level) => {
    const levelItems = itemsAtLevel(items, path, level)
    const isParent = level < deepest
    const parentLabel =
      level > 0
        ? itemsAtLevel(items, path, level - 1)[path[level - 1]]?.label
        : undefined
    return (
      <ContextMenuPanel
        // A new submenu is a new panel, measured and placed afresh.
        key={`${level}:${path.slice(0, level).join('.')}`}
        ref={(element) => {
          panelRefs.current[level] = element
        }}
        items={levelItems}
        label={parentLabel ?? label}
        activeIndex={isParent ? -1 : active}
        openSubmenuIndex={isParent ? active : -1}
        place={placeLevel(level)}
        rowRef={(index, element) => {
          const key = `${level}:${index}`
          if (element) rowRefs.current.set(key, element)
          else rowRefs.current.delete(key)
        }}
        onActivate={(index) => activate(level, index, false)}
        onHover={(index) => hover(level, index)}
        onPanelEnter={() => {
          if (level === deepest) clearHoverTimer()
        }}
        testId={level === 0 ? testId : testId && `${testId}-submenu`}
      />
    )
  })

  return createPagePortal(panels, document.body)
}
