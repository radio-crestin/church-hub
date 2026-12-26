import { ChevronDown, X } from 'lucide-react'
import { forwardRef, type KeyboardEvent, type ReactNode } from 'react'

interface SelectTriggerProps {
  id?: string
  listId: string
  isOpen: boolean
  activeId?: string
  label?: ReactNode
  icon?: ReactNode
  /** The chosen option's hint, quiet before the chevron. */
  hint?: string
  placeholder: string
  disabled?: boolean
  ariaLabel?: string
  ariaLabelledBy?: string
  size: SelectSize
  value?: string
  onToggle: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
  clearLabel?: string
  onClear?: () => void
  testId?: string
}

/** `title`: a page's name in a phone's top bar, tapped to choose another. */
export type SelectSize = 'lg' | 'md' | 'sm' | 'title'

const SIZES: Record<SelectSize, string> = {
  lg: 'h-11 rounded-[10px] px-3 text-base md:text-sm',
  md: 'h-9 touch:h-11 rounded-[10px] px-3 text-base md:text-sm',
  sm: 'h-8 touch:h-11 rounded-lg px-2.5 text-sm',
  // The bar's whole height takes the tap, the line under the name too.
  title:
    'relative rounded-md after:absolute after:inset-x-0 after:-top-[9px] after:h-14',
}

/**
 * The closed Select: the app's text-input look (the same height, field fill,
 * radius and type) with the value, or the placeholder in the hint colour,
 * and one chevron. A clear button sits beside the chevron when offered.
 */
export const SelectTrigger = forwardRef<HTMLButtonElement, SelectTriggerProps>(
  function SelectTrigger(
    {
      id,
      listId,
      isOpen,
      activeId,
      label,
      icon,
      hint,
      placeholder,
      disabled,
      ariaLabel,
      ariaLabelledBy,
      size,
      value,
      onToggle,
      onKeyDown,
      clearLabel,
      onClear,
      testId,
    },
    ref,
  ) {
    const clearable = !!onClear && label !== undefined && !disabled
    return (
      <>
        <button
          ref={ref}
          id={id}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen ? activeId : undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          disabled={disabled}
          data-testid={testId}
          data-value={value}
          onClick={onToggle}
          onKeyDown={onKeyDown}
          className={`flex w-full min-w-0 items-center text-left text-fg outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus aria-expanded:focus:ring-1 aria-expanded:focus:ring-inset aria-expanded:focus:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${size === 'title' ? 'gap-1' : 'gap-2 bg-field'} ${SIZES[size]}`}
        >
          {icon && (
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-fg-label [&>svg]:h-4 [&>svg]:w-4">
              {icon}
            </span>
          )}
          <span
            className={`min-w-0 truncate ${size === 'title' ? '' : 'flex-1'} ${label === undefined ? 'text-fg-hint' : ''}`}
          >
            {label ?? placeholder}
          </span>
          {hint && (
            <span className="shrink-0 text-xs text-fg-hint">{hint}</span>
          )}
          {clearable && <span className="w-5 shrink-0" aria-hidden="true" />}
          <ChevronDown
            strokeWidth={1.5}
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-fg-label"
          />
        </button>
        {clearable && (
          <button
            type="button"
            aria-label={clearLabel}
            data-testid={testId ? `${testId}-clear` : undefined}
            onClick={onClear}
            className={`absolute top-1/2 -translate-y-1/2 rounded-md p-0.5 text-fg-hint outline-none before:absolute before:-inset-3 hover:text-fg focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:fine)]:before:hidden ${
              size === 'sm' ? 'right-8' : 'right-9'
            }`}
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </button>
        )}
      </>
    )
  },
)
