import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useId } from 'react'

interface ChoiceSectionProps {
  icon: LucideIcon
  title: string
  body: string
  /** Beside the title, at the right (the native choice's Recommended). */
  aside?: ReactNode
  testId: string
  children: ReactNode
}

/**
 * One way to install, in the Install dialog: its title, what it gives, then
 * its action. The dialog parts the two with a hairline, not boxes.
 */
export function ChoiceSection({
  icon: Icon,
  title,
  body,
  aside,
  testId,
  children,
}: ChoiceSectionProps) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      data-testid={testId}
      className="py-4 first:pt-1 last:pb-0"
    >
      {/* The aside is part of the heading, so "Recommended" is read with it. */}
      <h3
        id={titleId}
        className="flex items-center gap-2 text-sm font-medium text-fg"
      >
        <Icon
          size={16}
          strokeWidth={1.5}
          className="shrink-0 text-fg-label"
          aria-hidden
        />
        <span className="min-w-0 flex-1">{title}</span>
        {aside}
      </h3>
      <p className="mt-1 text-sm text-fg-label">{body}</p>
      <div className="mt-3">{children}</div>
    </section>
  )
}
