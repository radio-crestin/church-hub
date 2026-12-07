import type { ReactNode } from 'react'

interface SettingsGroupProps {
  /** Stable id: the section's anchor, and the subpage it may become. */
  id: string
  title: string
  /** One short sentence saying what the group is for. */
  description: string
  testId?: string
  children: ReactNode
}

/** A titled group of settings cards on a long settings page. */
export function SettingsGroup({
  id,
  title,
  description,
  testId,
  children,
}: SettingsGroupProps) {
  const headingId = `${id}-title`

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      data-testid={testId}
      className="scroll-mt-4 space-y-4"
    >
      <div>
        <h2 id={headingId} className="text-lg font-semibold text-fg">
          {title}
        </h2>
        <p className="mt-0.5 text-sm text-fg-hint">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}
