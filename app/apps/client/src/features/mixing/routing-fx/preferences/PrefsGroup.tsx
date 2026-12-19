import type { ReactNode } from 'react'

interface PrefsGroupProps {
  title: string
  description: string
  testId: string
  children: ReactNode
}

/** A panel of the console's preferences of one kind: a title, a line on what they do, the controls in a row that wraps, aligned on their bottoms so a name on two lines keeps the row even. */
export function PrefsGroup({
  title,
  description,
  testId,
  children,
}: PrefsGroupProps) {
  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-line bg-panel px-4 py-3"
    >
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      <p className="text-xs text-fg-hint">{description}</p>
      <div className="mt-3 flex flex-wrap items-end gap-4">{children}</div>
    </section>
  )
}
