import { forwardRef } from 'react'

interface SwitchProps {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  className?: string
  id?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'data-testid'?: string
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  (
    {
      checked = false,
      onCheckedChange,
      disabled,
      className = '',
      id,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      ...ariaAndTestProps
    },
    ref,
  ) => {
    const inputId = id || `switch-${Math.random().toString(36).slice(2, 9)}`

    return (
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={checked}
        id={inputId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        {...ariaAndTestProps}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!checked)}
        className={`
          relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent
          touch:before:absolute touch:before:-inset-y-2.5 touch:before:-inset-x-0.5 touch:before:content-['']
          transition-colors duration-200 ease-in-out
          focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel
          ${checked ? 'bg-primary' : 'bg-line-strong'}
          ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
          ${className}
        `}
      >
        <span
          className={`
            pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0
            transition duration-200 ease-in-out
            ${checked ? 'translate-x-5' : 'translate-x-0'}
          `}
        />
      </button>
    )
  },
)

Switch.displayName = 'Switch'
