import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useId } from 'react'

interface ChoiceCardProps {
  icon: LucideIcon
  title: string
  body: string
  /** Beside the title, at the right (the native choice's Recommended). */
  aside?: ReactNode
  testId: string
  children: ReactNode
}

/** One way to install, in the Install dialog: its title, what it gives, then its action. */
export function ChoiceCard({
  icon: Icon,
  title,
  body,
  aside,
  testId,
  children,
}: ChoiceCardProps) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      data-testid={testId}
      className="rounded-[10px] border border-line p-4"
    >
      <div className="flex items-center gap-2">
        <Icon
          size={16}
          strokeWidth={1.5}
          className="shrink-0 text-fg-label"
          aria-hidden
        />
        <h3 id={titleId} className="min-w-0 flex-1 text-sm font-medium text-fg">
          {title}
        </h3>
        {aside}
      </div>
      <p className="mt-1 text-sm text-fg-label">{body}</p>
      <div className="mt-3">{children}</div>
    </section>
  )
}
