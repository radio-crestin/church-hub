import type { ComponentType, ReactNode } from 'react'

interface StreamPanelRowProps {
  icon: ComponentType<{ className?: string }>
  name: string
  /** What it does now: at most two lines, cut after them. */
  children: ReactNode
  /** All of it, where two lines may not be enough. */
  tooltip?: string
  /** Its link, or the steps that lead to one. */
  aside?: ReactNode
  testId?: string
}

/**
 * One row of the livestream's panel: what it is and what it does now, then its
 * link; under each other where the panel is narrow.
 */
export function StreamPanelRow({
  icon: Icon,
  name,
  children,
  tooltip,
  aside,
  testId,
}: StreamPanelRowProps) {
  return (
    <div
      data-testid={testId}
      className="flex h-26 flex-col justify-center gap-1 border-line px-3 not-first:border-t @xl:h-12 @xl:flex-row @xl:items-center @xl:gap-4"
    >
      <div className="flex h-10 min-w-0 items-center gap-2.5 @xl:flex-1">
        <Icon className="size-4 shrink-0 text-fg-hint" />
        <div
          data-testid="stream-row-words"
          data-tooltip={tooltip}
          className="line-clamp-2 min-w-0 text-sm text-fg-label"
        >
          <span className="font-medium text-fg">{name}</span>
          {' · '}
          {children}
        </div>
      </div>
      <div className="flex min-h-8 min-w-0 shrink-0 items-center gap-1 touch:min-h-11 @xl:w-[45%] @xl:justify-end">
        {aside}
      </div>
    </div>
  )
}
