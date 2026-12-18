import type { ReactNode } from 'react'

interface ToolStripeProps {
  side: 'left' | 'right'
  label: string
  children: ReactNode
}

/**
 * A stripe of icons along the workspace's edge, as in IntelliJ: what opens
 * a view or shows a pane is one click away, whatever the view.
 */
export function ToolStripe({ side, label, children }: ToolStripeProps) {
  return (
    <nav
      aria-label={label}
      data-testid={`mixing-stripe-${side}`}
      className="flex w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto rounded-xl border border-line bg-panel py-1 [scrollbar-width:none]"
    >
      {children}
    </nav>
  )
}
