import type { ReactNode } from 'react'

interface StepCardProps {
  title: string
  children: ReactNode
  testId: string
}

/** One question of the editor: when, what, and how it ends. */
export function StepCard({ title, children, testId }: StepCardProps) {
  return (
    <section
      aria-label={title}
      data-testid={testId}
      className="rounded-xl border border-line bg-panel p-4"
    >
      <h2 className="text-[15px] font-semibold text-fg">{title}</h2>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </section>
  )
}
