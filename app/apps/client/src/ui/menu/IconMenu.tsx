import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'

import { useIsPhone } from '~/hooks/useIsPhone'
import { MenuPopover } from './MenuPopover'

interface IconMenuProps {
  icon: LucideIcon
  /** The button's tooltip and name: what it is and what is chosen now. */
  label: string
  menuLabel: string
  testId: string
  /** What is chosen now, for `data-value`. */
  value: string | number
  /** Something other than the default is chosen: filled, as a set bookmark is. */
  marked?: boolean
  disabled?: boolean
  prefer: 'up' | 'down'
  align: 'start' | 'end'
  /** On a phone the menu is a sheet at the bottom of the screen. */
  sheetOnPhone?: boolean
  widthClass: string
  /** The menu's rows (`menuitem`, `menuitemradio`). */
  children: (close: () => void) => ReactNode
}

/**
 * A quiet square icon button that opens a menu of its own rows, for the
 * choices about a preview: 36px, or 44px under a finger on a small screen.
 */
export function IconMenu({
  icon: Icon,
  label,
  menuLabel,
  testId,
  value,
  marked = false,
  disabled,
  prefer,
  align,
  sheetOnPhone = false,
  widthClass,
  children,
}: IconMenuProps) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const isPhone = useIsPhone()
  const close = () => setOpen(false)
  const tone = marked
    ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
    : open
      ? 'bg-selected text-fg'
      : 'bg-field text-fg-label'

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid={testId}
        data-value={value}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus disabled:opacity-50 max-md:h-11 max-md:w-11 touch:max-lg:h-11 touch:max-lg:w-11 ${tone}`}
      >
        <Icon
          size={18}
          strokeWidth={1.5}
          aria-hidden
          className={marked ? 'fill-current' : undefined}
        />
      </button>
      {open && (
        <MenuPopover
          anchor={buttonRef}
          label={menuLabel}
          prefer={prefer}
          align={align}
          asSheet={sheetOnPhone && isPhone}
          widthClass={widthClass}
          onClose={close}
        >
          {children(close)}
        </MenuPopover>
      )}
    </>
  )
}
