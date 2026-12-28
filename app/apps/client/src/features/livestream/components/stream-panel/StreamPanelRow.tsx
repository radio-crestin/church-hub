import type { ComponentType, ReactNode } from 'react'

import { LAST_TWO_ROWS, LINK_ROW } from './rowHeights'

interface StreamPanelRowProps {
  icon: ComponentType<{ className?: string }>
  name: string
  /** What it does now, in a line or two. */
  children: ReactNode
  /** More on it, for a mouse. */
  tooltip?: string
  /** It says what is wrong and what to do: that needs the next row's place too. */
  isProblem?: boolean
  /** Its link, or the steps that lead to one. */
  aside?: ReactNode
  testId?: string
}

/**
 * One row of the livestream's panel: what it is and what it does now, then its
 * link; under each other where the panel is narrow. Its place never changes:
 * longer words go down over the next row.
 */
export function StreamPanelRow({
  icon: Icon,
  name,
  children,
  tooltip,
  isProblem = false,
  aside,
  testId,
}: StreamPanelRowProps) {
  return (
    <div className={`relative border-line not-first:border-t ${LINK_ROW}`}>
      <div
        data-testid={testId}
        className={`absolute inset-x-0 top-0 flex flex-col justify-center gap-1 rounded-xl bg-panel px-3 py-1 @xl:flex-row @xl:items-center @xl:gap-4 ${isProblem ? `z-10 ${LAST_TWO_ROWS}` : 'min-h-full'}`}
      >
        <div className="flex min-h-10 min-w-0 items-center gap-2.5 @xl:flex-1">
          <Icon className="size-4 shrink-0 text-fg-hint" />
          <div
            data-testid="stream-row-words"
            data-tooltip={tooltip}
            className="line-clamp-5 min-w-0 break-words text-sm text-fg-label @xl:line-clamp-4"
          >
            <span className="font-medium text-fg">{name}</span>
            {' · '}
            {children}
          </div>
        </div>
        <div className="flex min-h-8 min-w-0 shrink-0 items-center gap-1 touch:min-h-11 @xl:justify-end @xl:has-[[data-link]]:w-[45%]">
          {aside}
        </div>
      </div>
    </div>
  )
}
