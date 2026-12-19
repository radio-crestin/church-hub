import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

interface HostFxNoticeProps {
  children: ReactNode
  /** A button or two at its end. */
  action?: ReactNode
  testId?: string
}

/** Something that needs the operator: an amber mark, the words, and what to do about it. */
export function HostFxNotice({ children, action, testId }: HostFxNoticeProps) {
  return (
    <div
      role="status"
      data-testid={testId}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-panel px-3 py-2.5 text-sm text-fg-body"
    >
      <TriangleAlert
        aria-hidden="true"
        size={16}
        strokeWidth={1.5}
        className="shrink-0 text-meter-hot"
      />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
      {action}
    </div>
  )
}
