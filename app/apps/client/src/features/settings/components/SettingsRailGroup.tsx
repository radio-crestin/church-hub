import type { ReactNode } from 'react'

interface SettingsRailGroupProps {
  label: string
  children: ReactNode
}

/** A group in a settings rail: its label, then its rows. */
export function SettingsRailGroup({ label, children }: SettingsRailGroupProps) {
  return (
    <div>
      <div className="px-2.5 py-1.5 text-xs font-medium text-fg-hint">
        {label}
      </div>
      <div className="mt-0.5 space-y-0.5">{children}</div>
    </div>
  )
}
