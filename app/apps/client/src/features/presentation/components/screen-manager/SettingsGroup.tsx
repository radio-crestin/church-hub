import type { ReactNode } from 'react'

interface SettingsGroupProps {
  title: string
  testId: string
  children: ReactNode
}

/** A titled group of a screen's settings in Settings → Screens. */
export function SettingsGroup({ title, testId, children }: SettingsGroupProps) {
  return (
    <section data-testid={testId} className="min-w-0 py-3">
      <h3 className="text-sm font-medium text-fg-label">{title}</h3>
      {children}
    </section>
  )
}
