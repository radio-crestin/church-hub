import { ExternalLink } from 'lucide-react'
import type { ReactNode } from 'react'

/** A link out to the web app, drawn as an outline button; opens in a new tab. */
export function OutlineLink({
  href,
  children,
  testId,
}: {
  href: string
  children: ReactNode
  testId?: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-8 touch:h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
      data-testid={testId}
    >
      <ExternalLink strokeWidth={1.5} className="h-4 w-4" />
      {children}
    </a>
  )
}
