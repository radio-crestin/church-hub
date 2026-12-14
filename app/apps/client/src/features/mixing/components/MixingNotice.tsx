import { Info, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface MixingNoticeProps {
  icon?: LucideIcon
  children: ReactNode
  testId?: string
}

/** A quiet line above the strips saying why they can't be changed right now. */
export function MixingNotice({
  icon: Icon = Info,
  children,
  testId,
}: MixingNoticeProps) {
  return (
    <p
      data-testid={testId}
      className="flex items-start gap-2 rounded-lg bg-field px-3 py-2 text-sm text-fg-label"
    >
      <Icon strokeWidth={1.75} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
