import { Check, ChevronRight } from 'lucide-react'
import { forwardRef } from 'react'

import { KeyboardShortcutBadge } from '~/ui/kbd'
import type { ContextMenuItem } from './contextMenuTypes'

interface ContextMenuRowProps {
  item: ContextMenuItem
  isActive: boolean
  isSubmenuOpen: boolean
  onActivate: () => void
  onHover: () => void
}

function rowRole(item: ContextMenuItem) {
  if (item.checked === undefined) return 'menuitem'
  return item.toggle ? 'menuitemcheckbox' : 'menuitemradio'
}

/**
 * One row: icon, label, then a tick, a keycap or a submenu chevron. An on/off
 * row ticks in the icon's place, so the menu keeps its width either way.
 */
export const ContextMenuRow = forwardRef<
  HTMLButtonElement,
  ContextMenuRowProps
>(function ContextMenuRow(
  { item, isActive, isSubmenuOpen, onActivate, onHover },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      role={rowRole(item)}
      aria-checked={item.checked}
      aria-haspopup={item.submenu ? 'menu' : undefined}
      aria-expanded={item.submenu ? isSubmenuOpen : undefined}
      aria-disabled={item.disabled || undefined}
      data-testid={item.testId}
      tabIndex={isActive ? 0 : -1}
      onClick={() => !item.disabled && onActivate()}
      onMouseEnter={onHover}
      className={`flex w-full min-h-8 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-fg outline-none [@media(pointer:coarse)]:min-h-11 ${
        isActive || isSubmenuOpen ? 'bg-hover' : ''
      } ${item.disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
    >
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-fg-label [&>svg]:h-4 [&>svg]:w-4">
        {item.toggle ? item.checked && <Check strokeWidth={1.5} /> : item.icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.checked && !item.toggle && (
        <Check strokeWidth={1.5} className="h-4 w-4 shrink-0 text-fg" />
      )}
      {item.shortcut && (
        <KeyboardShortcutBadge
          shortcut={item.shortcut}
          variant="muted"
          className="shrink-0"
        />
      )}
      {item.submenu && (
        <ChevronRight
          strokeWidth={1.75}
          className="h-3.5 w-3.5 shrink-0 text-fg-hint"
        />
      )}
    </button>
  )
})
