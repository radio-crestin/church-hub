import type { ReactNode } from 'react'

interface SettingsGroupProps {
  title: string
  testId: string
  /** How the rows sit under the title: stacked with hairlines by default. */
  bodyClassName?: string
  children: ReactNode
}

/** A titled group of a screen's settings in Settings → Screens. */
export function SettingsGroup({
  title,
  testId,
  bodyClassName = 'divide-y divide-line/60',
  children,
}: SettingsGroupProps) {
  return (
    <section data-testid={testId} className="min-w-0">
      <h4 className="text-sm font-medium text-fg-label">{title}</h4>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}
