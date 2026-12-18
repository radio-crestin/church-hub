import type { ReactNode } from 'react'

interface StepCardProps {
  number: number
  title: string
  /** One line under the title: what this step is for. */
  hint?: string
  children: ReactNode
  testId: string
}

/** One numbered step of a room measurement. */
export function StepCard({
  number,
  title,
  hint,
  children,
  testId,
}: StepCardProps) {
  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-line bg-panel p-3 sm:p-4"
      data-testid={testId}
    >
      <header className="flex items-start gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-field text-xs font-semibold text-fg tabular-nums">
          {number}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {hint && <p className="text-sm text-fg-hint">{hint}</p>}
        </div>
      </header>
      <div className="flex flex-col gap-3 sm:pl-9">{children}</div>
    </section>
  )
}
