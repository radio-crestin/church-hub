import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  hint?: string
  /** A button under the hint, e.g. to clear the filters that hide everything */
  action?: ReactNode
  /** Draws its own panel, where it doesn't already stand on one. */
  panel?: boolean
  testId?: string
}

/**
 * What a list or a view shows while it has nothing: an icon, a line, and a
 * hint, in the middle of all the room its place has (a flex column gives it
 * what its other children leave). In a plain block it is as tall as its text.
 */
export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  panel = false,
  testId,
}: EmptyStateProps) {
  return (
    <div
      data-testid={testId}
      data-fills-page
      className={`flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center ${panel ? 'rounded-xl border border-line bg-panel' : ''}`}
    >
      <Icon strokeWidth={1.5} className="h-8 w-8 shrink-0 text-fg-hint" />
      <p className="w-full max-w-md text-balance break-words font-medium text-fg">
        {title}
      </p>
      {hint && (
        <p className="w-full max-w-md text-balance break-words text-sm text-fg-hint">
          {hint}
        </p>
      )}
      {action}
    </div>
  )
}
