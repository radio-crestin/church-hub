import { Check, ChevronDown, type LucideIcon, MoreVertical } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'

/**
 * A single row in the menu. `active` turns the row into a toggle
 * (`menuitemcheckbox`) so switches like "bookmark" keep their on/off meaning
 * once they lose their standalone coloured button.
 */
export interface ActionMenuItem {
  id: string
  label: string
  /** Short "what does this do" line under the label. */
  description?: string
  icon: React.ReactNode
  onSelect: () => void
  disabled?: boolean
  active?: boolean
  testId?: string
}

interface ActionMenuProps {
  items: ActionMenuItem[]
  /** Accessible name of the trigger and its tooltip, e.g. "More". */
  label: string
  /** Writes the name on the trigger, with a chevron, in place of the icon. */
  showsLabel?: boolean
  testId?: string
  className?: string
  /** Which trigger edge the panel lines up with. */
  align?: 'start' | 'end'
  /**
   * `compact` is the size of the small icon buttons in a panel header, so a
   * header that gains the trigger keeps its height.
   */
  size?: 'default' | 'compact'
  /** The trigger's icon; "more" (three dots) when not given. */
  icon?: LucideIcon
}

const PANEL_MIN_WIDTH = 264
const PANEL_MAX_WIDTH = 320
const ESTIMATED_ROW_HEIGHT = 56
/** Between the trigger and the panel. */
const PANEL_GAP = 6
/** Kept clear between the panel and the screen's edges. */
const VIEWPORT_MARGIN = 8

/** Menus opened from inside a <dialog> must portal into it or they render behind. */
function getPortalContainer(element: HTMLElement | null): HTMLElement {
  let current = element
  while (current) {
    if (current.tagName === 'DIALOG') return current
    current = current.parentElement
  }
  return document.body
}

export function ActionMenu({
  items,
  label,
  showsLabel = false,
  testId,
  className,
  align = 'end',
  size = 'default',
  icon: TriggerIcon = MoreVertical,
}: ActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [position, setPosition] = useState<{
    top?: number
    bottom?: number
    left: number
    minWidth: number
    maxHeight?: number
  }>({ left: 0, minWidth: PANEL_MIN_WIDTH })

  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const menuId = useId()

  const enabledIndexes = items
    .map((item, index) => (item.disabled ? -1 : index))
    .filter((index) => index >= 0)

  const close = useCallback((focusTrigger = true) => {
    setIsOpen(false)
    setActiveIndex(-1)
    if (focusTrigger) buttonRef.current?.focus()
  }, [])

  const updatePosition = useCallback(() => {
    const trigger = buttonRef.current
    if (!trigger) return

    // The panel is fixed, so everything here is in viewport coordinates.
    const rect = trigger.getBoundingClientRect()
    // It is already mounted when this runs, so its real content height and
    // width are known; a long list gets the room there is and scrolls.
    const panelHeight =
      panelRef.current?.scrollHeight ?? items.length * ESTIMATED_ROW_HEIGHT
    const spaceBelow =
      window.innerHeight - rect.bottom - PANEL_GAP - VIEWPORT_MARGIN
    const spaceAbove = rect.top - PANEL_GAP - VIEWPORT_MARGIN
    const openUpward = panelHeight > spaceBelow && spaceAbove > spaceBelow
    const minWidth = Math.max(PANEL_MIN_WIDTH, rect.width)
    // The panel is as wide as its rows (up to a cap), so a long label makes it
    // wider than the minimum; line up by the real width.
    const panelWidth = Math.max(minWidth, panelRef.current?.offsetWidth ?? 0)

    // Keep the panel on screen on narrow viewports instead of letting it
    // overflow past the right edge.
    const preferredLeft = align === 'end' ? rect.right - panelWidth : rect.left
    const maxLeft = window.innerWidth - panelWidth - VIEWPORT_MARGIN
    const left = Math.max(VIEWPORT_MARGIN, Math.min(preferredLeft, maxLeft))

    setPosition(
      openUpward
        ? {
            bottom: window.innerHeight - rect.top + PANEL_GAP,
            left,
            minWidth,
            maxHeight: spaceAbove,
          }
        : {
            top: rect.bottom + PANEL_GAP,
            left,
            minWidth,
            maxHeight: spaceBelow,
          },
    )
  }, [align, items.length])

  useEffect(() => {
    if (!isOpen) return

    updatePosition()

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (containerRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      close(false)
    }

    function handleReposition() {
      updatePosition()
    }

    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('resize', handleReposition)
    window.addEventListener('scroll', handleReposition, true)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('resize', handleReposition)
      window.removeEventListener('scroll', handleReposition, true)
    }
  }, [isOpen, updatePosition, close])

  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      itemRefs.current[activeIndex]?.focus()
    }
  }, [isOpen, activeIndex])

  const open = (focusIndex: number) => {
    setIsOpen(true)
    setActiveIndex(focusIndex)
  }

  const moveFocus = (delta: number) => {
    if (enabledIndexes.length === 0) return
    const currentPosition = enabledIndexes.indexOf(activeIndex)
    const nextPosition =
      currentPosition === -1
        ? delta > 0
          ? 0
          : enabledIndexes.length - 1
        : (currentPosition + delta + enabledIndexes.length) %
          enabledIndexes.length
    setActiveIndex(enabledIndexes[nextPosition])
  }

  const handleTriggerKeyDown = (event: React.KeyboardEvent) => {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'Enter' ||
      event.key === ' '
    ) {
      event.preventDefault()
      // Pages bind their own arrow/Escape shortcuts (next slide, back to the
      // list). While the menu has the keyboard, it keeps those keys to itself.
      event.stopPropagation()
      open(enabledIndexes[0] ?? -1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      open(enabledIndexes[enabledIndexes.length - 1] ?? -1)
    }
  }

  // An open menu owns the navigation keys. The capture phase matters: the song
  // and Bible pages listen for Escape and the arrows on the document, and
  // without this a press to close the menu also navigated the page away.
  useEffect(() => {
    if (!isOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      const handled = [
        'ArrowDown',
        'ArrowUp',
        'Home',
        'End',
        'Escape',
        'Tab',
        'Enter',
        ' ',
      ].includes(event.key)
      if (!handled) return

      if (event.key !== 'Tab') event.preventDefault()
      event.stopPropagation()

      switch (event.key) {
        case 'ArrowDown':
          moveFocus(1)
          break
        case 'ArrowUp':
          moveFocus(-1)
          break
        case 'Home':
          setActiveIndex(enabledIndexes[0] ?? -1)
          break
        case 'End':
          setActiveIndex(enabledIndexes[enabledIndexes.length - 1] ?? -1)
          break
        case 'Escape':
          close()
          break
        // Picks the focused row here: the presentation shortcuts on the
        // document would otherwise take Enter and Space first.
        case 'Enter':
        case ' ':
          if (items[activeIndex]) handleSelect(items[activeIndex], true)
          break
        case 'Tab':
          close(false)
          break
        default:
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  })

  /**
   * Chosen with the keyboard (a click with no pointer, `detail` 0), focus goes
   * back to the trigger; chosen with the mouse it doesn't, or WebKit draws the
   * trigger's keyboard focus ring after every pick.
   */
  const handleSelect = (item: ActionMenuItem, byKeyboard: boolean) => {
    if (item.disabled) return
    close(byKeyboard)
    item.onSelect()
  }

  if (items.length === 0) return null

  const panel = (
    <div
      ref={panelRef}
      id={menuId}
      role="menu"
      aria-label={label}
      data-testid={testId ? `${testId}-panel` : undefined}
      className={`fixed z-50 overflow-y-auto scrollbar-thin rounded-[10px] border border-line bg-panel p-1 shadow-popover`}
      style={{
        top: position.top,
        bottom: position.bottom,
        left: position.left,
        minWidth: position.minWidth,
        maxHeight: position.maxHeight,
        width: 'max-content',
        maxWidth: `min(calc(100vw - 1rem), ${PANEL_MAX_WIDTH}px)`,
      }}
    >
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          ref={(element) => {
            itemRefs.current[index] = element
          }}
          role={item.active === undefined ? 'menuitem' : 'menuitemcheckbox'}
          aria-checked={item.active === undefined ? undefined : item.active}
          disabled={item.disabled}
          data-testid={item.testId}
          tabIndex={index === activeIndex ? 0 : -1}
          onClick={(event) => handleSelect(item, event.detail === 0)}
          onMouseEnter={() => !item.disabled && setActiveIndex(index)}
          className="w-full flex items-start gap-2.5 rounded-lg px-2.5 py-2 touch:py-3 text-left transition-colors hover:bg-hover focus:bg-hover focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <span className="shrink-0 mt-px w-4 h-4 inline-flex items-center justify-center text-fg-label [&>svg]:w-4 [&>svg]:h-4">
            {item.icon}
          </span>
          <span className="min-w-0 flex-1">
            {/* Wraps rather than truncates, so a long label still reads whole
                within the panel's capped width. */}
            <span className="block text-sm font-medium text-fg">
              {item.label}
            </span>
            {item.description && (
              <span className="block text-xs text-fg-hint">
                {item.description}
              </span>
            )}
          </span>
          {item.active && (
            <Check
              strokeWidth={1.5}
              className="shrink-0 mt-px w-4 h-4 text-fg"
            />
          )}
        </button>
      ))}
    </div>
  )

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex ${className ?? ''}`}
    >
      <button
        ref={buttonRef}
        type="button"
        data-testid={testId}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-label={label}
        onClick={() => (isOpen ? close(false) : open(-1))}
        onKeyDown={handleTriggerKeyDown}
        className={
          showsLabel
            ? `inline-flex items-center gap-1.5 h-8 px-2.5 touch:h-11 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
                isOpen
                  ? 'bg-selected text-fg'
                  : 'text-fg-label hover:bg-hover hover:text-fg'
              }`
            : size === 'compact'
              ? `inline-flex items-center justify-center p-1.5 touch:min-h-11 touch:min-w-11 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  isOpen
                    ? 'bg-selected text-fg'
                    : 'text-fg-label hover:bg-hover hover:text-fg'
                }`
              : `inline-flex items-center justify-center h-8 w-8 touch:h-11 touch:w-11 rounded-lg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  isOpen
                    ? 'bg-selected text-fg'
                    : 'bg-raised text-fg-label hover:bg-hover hover:text-fg'
                }`
        }
      >
        {showsLabel ? (
          <>
            {label}
            <ChevronDown
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-3.5 w-3.5 text-fg-hint"
            />
          </>
        ) : (
          <TriggerIcon
            size={size === 'compact' ? 14 : 16}
            strokeWidth={size === 'compact' ? 1.75 : 1.5}
          />
        )}
      </button>
      {isOpen && createPagePortal(panel, getPortalContainer(buttonRef.current))}
    </div>
  )
}
