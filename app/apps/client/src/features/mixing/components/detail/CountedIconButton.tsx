import type { LucideIcon } from 'lucide-react'

import { HeaderIconButton } from '~/ui/button'

interface CountedIconButtonProps {
  icon: LucideIcon
  /** What it opens, with how many when there are any: "Sound notes: 2". */
  label: string
  /** How many are inside; no number at 0. */
  count: number
  onClick: () => void
  testId: string
}

/** An icon button with a small number beside it: how much is inside. */
export function CountedIconButton({
  icon: Icon,
  label,
  count,
  onClick,
  testId,
}: CountedIconButtonProps) {
  return (
    <HeaderIconButton
      label={label}
      aria-haspopup="dialog"
      onClick={onClick}
      data-testid={testId}
      className="w-auto! min-w-11 gap-1 px-2 md:min-w-8"
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      {count > 0 && (
        <span
          aria-hidden="true"
          data-testid={`${testId}-count`}
          className="text-xs font-medium tabular-nums"
        >
          {count}
        </span>
      )}
    </HeaderIconButton>
  )
}
