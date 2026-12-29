import type { ReactNode } from 'react'

interface RoutingGroupProps {
  title: string
  /** One line on what these outs are. */
  description: string
  testId: string
  /** On the title's row, at its end. */
  action?: ReactNode
  children: ReactNode
}

/** A panel of outs of one kind (Main, Aux, Ultranet, USB): a title and a compact list. */
export function RoutingGroup({
  title,
  description,
  testId,
  action,
  children,
}: RoutingGroupProps) {
  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-line bg-panel px-4 py-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-fg">{title}</h3>
          <p className="text-xs text-fg-hint">{description}</p>
        </div>
        {action}
      </div>
      <ul className="mt-1 divide-y divide-line">{children}</ul>
    </section>
  )
}
