import { Info, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface MixingNoticeProps {
  icon?: LucideIcon
  children: ReactNode
  /** Something needs attention, but the operator can go on. */
  tone?: 'warning'
  /** A button that fixes it, at the end of the line. */
  action?: ReactNode
  testId?: string
}

/** A quiet line above the strips saying why they can't be changed right now. */
export function MixingNotice({
  icon: Icon = Info,
  children,
  tone,
  action,
  testId,
}: MixingNoticeProps) {
  return (
    <div
      data-testid={testId}
      className="flex min-h-10 items-center gap-2 rounded-lg border border-line bg-panel py-1 pl-3 pr-1 text-sm text-fg-label"
    >
      <Icon
        strokeWidth={1.75}
        className={`h-3.5 w-3.5 shrink-0 ${tone === 'warning' ? 'text-warning' : ''}`}
      />
      <p className="min-w-0 flex-1">{children}</p>
      {action}
    </div>
  )
}
