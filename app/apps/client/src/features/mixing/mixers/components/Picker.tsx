import { ChevronDown } from 'lucide-react'
import {
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { InPhoneTopBarContext } from '~/ui/layout/in-phone-top-bar'

/** A row of the list moved with the keys: Escape puts it back, and the list stays. */
const PICKED_UP_ROW = '[aria-roledescription="sortable"][aria-pressed="true"]'

interface PickerProps {
  /** What the button says: what is chosen now. */
  children: ReactNode
  /** Its accessible name, and the list's. */
  label: string
  listLabel: string
  tooltip?: string
  disabled?: boolean
  testId: string
  listTestId: string
  /** The connection's state, on the mixer's button. */
  state?: string
  /** Its button says two lines, on a wide screen. */
  isTall?: boolean
  /** The side of the button the list lines up with, on a wide screen. */
  align?: 'start' | 'end'
  /** The list's width, on a wide screen. */
  widthClass?: string
  list: (close: () => void) => ReactNode
}

/**
 * A selector (the mixer's, its configurations', the list of tabs): a button
 * with what is chosen, and the list it opens. A dropdown on a wide screen, a
 * sheet from the bottom on a phone.
 */
export function Picker({
  children,
  label,
  listLabel,
  tooltip,
  disabled,
  testId,
  listTestId,
  state,
  isTall = false,
  align = 'start',
  widthClass = 'md:w-80',
  list,
}: PickerProps) {
  // On a phone, the line under the page's name.
  const inTopBar = useContext(InPhoneTopBarContext)
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!isOpen) return
    // A row's menu and a dialog open over the page: clicks there stay in the picker.
    const isInside = (target: EventTarget | null) =>
      target instanceof Element &&
      (rootRef.current?.contains(target) ||
        target.closest('[role="menu"], dialog') !== null)
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape' || document.querySelector('dialog[open]'))
          return
        // Never the page's own Escape too, which hides the slide on the screens.
        event.stopPropagation()
        if (rootRef.current?.querySelector(PICKED_UP_ROW)) return
        triggerRef.current?.focus()
        setIsOpen(false)
      } else if (!isInside(event.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [isOpen])

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        data-tooltip={tooltip}
        aria-label={label}
        data-testid={testId}
        data-state={state}
        className={`flex min-w-0 items-center focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-60 ${
          inTopBar
            ? // The bar's whole height takes the tap, the page's name too.
              'relative h-4 max-w-full gap-1.5 rounded-sm text-xs text-fg-hint after:absolute after:inset-x-0 after:-top-[31px] after:h-14'
            : `${isTall ? 'h-10' : 'h-8'} max-w-full gap-2 rounded-lg px-2 text-sm text-fg hover:bg-hover max-md:h-11 pointer-coarse:h-11`
        }`}
      >
        {children}
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-3.5 w-3.5 shrink-0 text-fg-hint"
        />
      </button>
      {isOpen && (
        // On a phone the list is a sheet over a dimmed page; a tap there closes it.
        <div
          aria-hidden="true"
          onPointerDown={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      {isOpen && (
        <div
          id={panelId}
          role="dialog"
          aria-label={listLabel}
          data-testid={listTestId}
          className={`z-50 overflow-y-auto whitespace-normal border border-line bg-panel p-1 shadow-popover max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[80dvh] max-md:rounded-t-xl max-md:pb-[max(0.25rem,env(safe-area-inset-bottom))] md:absolute md:top-full md:mt-1 md:max-h-[70vh] md:rounded-xl ${widthClass} ${
            align === 'end' ? 'md:right-0' : 'md:left-0'
          }`}
        >
          <p className="px-2 pt-2 pb-1 text-xs font-medium text-fg-hint">
            {listLabel}
          </p>
          {list(() => setIsOpen(false))}
        </div>
      )}
    </div>
  )
}
