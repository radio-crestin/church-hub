import { forwardRef } from 'react'

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'raised'
  | 'ghost'
  | 'danger'
  | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  children: React.ReactNode
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white hover:bg-primary/90',
  secondary: 'bg-field text-fg hover:bg-hover',
  /** A header's secondary action, raised off the page's background (DESIGN.md). */
  raised:
    'bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover',
  ghost: 'bg-transparent text-fg-label hover:bg-hover hover:text-fg',
  danger: 'bg-danger-fill text-white hover:bg-danger-fill/90',
  outline:
    'bg-transparent text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover',
}

/** On a touch screen every button is at least a finger's 44px. */
const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm touch:min-h-11',
  md: 'h-9 px-3.5 text-sm touch:min-h-11',
  lg: 'h-11 px-5 text-sm',
  icon: 'h-8 w-8 touch:min-h-11 touch:min-w-11',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      className = '',
      children,
      disabled,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={`inline-flex items-center justify-center gap-2 font-medium rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
        {...props}
      >
        {children}
      </button>
    )
  },
)

Button.displayName = 'Button'
