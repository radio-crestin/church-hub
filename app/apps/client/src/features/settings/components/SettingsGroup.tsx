import { type ReactNode, useId } from 'react'

interface SettingsGroupProps {
  title: string
  /** One short sentence saying what the group is for. */
  description: string
  testId?: string
  children: ReactNode
}

/** A titled group of settings cards on a long settings page. */
export function SettingsGroup({
  title,
  description,
  testId,
  children,
}: SettingsGroupProps) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      data-testid={testId}
      className="space-y-4"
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
