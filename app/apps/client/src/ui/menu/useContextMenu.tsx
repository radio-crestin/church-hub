import { useCallback, useRef, useState } from 'react'

import { ContextMenu } from './ContextMenu'
import type { ContextMenuItem, MenuPoint } from './contextMenuTypes'
import { isContextMenuKey } from './isContextMenuKey'
import { useLongPress } from './useLongPress'

/** What a row's menu shows; built only when it opens. */
export interface ContextMenuContent {
  items: ContextMenuItem[]
  /** Accessible name of the menu, e.g. the song's title. */
  label: string
}

interface OpenMenu extends ContextMenuContent {
  /** Each opening is a fresh menu, placed and focused anew. */
  id: number
  point: MenuPoint
  focusFirst: boolean
  returnFocus: HTMLElement | null
}

/** Where a menu opened from the keyboard goes: just under the row's start. */
function pointBelow(element: Element): MenuPoint {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + Math.min(24, rect.width / 2), y: rect.bottom }
}

/**
 * The right-click menu of a list's rows. One per list: `triggerProps` goes on
 * every row and opens that row's menu on a right-click, a long press, the
 * Menu key or Shift+F10; `element` renders whichever menu is open.
 */
export function useContextMenu(testId?: string) {
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const menuRef = useRef<OpenMenu | null>(null)
  menuRef.current = menu
  const openCount = useRef(0)
  const longPress = useLongPress()

  const show = useCallback(
    (content: ContextMenuContent, point: MenuPoint, focusFirst: boolean) => {
      if (content.items.length === 0) return
      const focused = document.activeElement
      openCount.current += 1
      setMenu({
        ...content,
        id: openCount.current,
        point,
        focusFirst,
        returnFocus: focused instanceof HTMLElement ? focused : null,
      })
    },
    [],
  )

  /** Opens a row's menu from the keyboard, e.g. for the row a search selected. */
  const openFor = useCallback(
    (element: Element, content: ContextMenuContent) =>
      show(content, pointBelow(element), true),
    [show],
  )

  const close = useCallback((restoreFocus: boolean) => {
    const returnFocus = menuRef.current?.returnFocus
    setMenu(null)
    if (restoreFocus && returnFocus?.isConnected) {
      returnFocus.focus({ preventScroll: true })
    }
  }, [])

  const triggerProps = useCallback(
    (
      /** `point`: where it opens; `pointer`: under a pointer or a finger, not from the keyboard. */
      getContent: (point: MenuPoint, pointer: boolean) => ContextMenuContent,
    ) => ({
      onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
        event.preventDefault()
        // Android follows a long press with its own contextmenu event.
        if (longPress.hasFired()) return
        const point = { x: event.clientX, y: event.clientY }
        show(getContent(point, true), point, false)
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (!isContextMenuKey(event)) return
        event.preventDefault()
        event.stopPropagation()
        const point = pointBelow(event.currentTarget)
        show(getContent(point, false), point, true)
      },
      onPointerDown: (event: React.PointerEvent<HTMLElement>) =>
        longPress.begin(event, (point) =>
          show(getContent(point, true), point, false),
        ),
      onPointerMove: longPress.move,
      onPointerUp: longPress.cancel,
      onPointerCancel: longPress.cancel,
      // The finger lifting after a long press must not also open the row.
      onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
        if (!longPress.consume()) return
        event.preventDefault()
        event.stopPropagation()
      },
    }),
    [show, longPress],
  )

  const element = menu ? (
    <ContextMenu
      key={menu.id}
      items={menu.items}
      point={menu.point}
      label={menu.label}
      focusFirst={menu.focusFirst}
      onClose={close}
      testId={testId}
    />
  ) : null

  return { triggerProps, openFor, element, isOpen: menu !== null }
}
