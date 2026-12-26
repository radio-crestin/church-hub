import type { LucideIcon } from 'lucide-react'

import { Button } from '~/ui/button'

interface CountedButtonProps {
  icon: LucideIcon
  /** What it opens. */
  label: string
  /** How many are inside; no number at 0. */
  count: number
  onClick: () => void
  testId: string
}

/** A panel header's button with its name and how much is inside. */
export function CountedButton({
  icon: Icon,
  label,
  count,
  onClick,
  testId,
}: CountedButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-haspopup="dialog"
      onClick={onClick}
      data-testid={testId}
      className="shrink-0 gap-1.5! px-2! max-md:h-11"
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      {label}
      {count > 0 && (
        <span
          data-testid={`${testId}-count`}
          className="text-xs tabular-nums text-fg-hint"
        >
          {count}
        </span>
      )}
    </Button>
  )
}
