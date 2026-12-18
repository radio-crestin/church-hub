import type { ReactNode } from 'react'

interface SetupToolbarProps {
  /** What it filters or switches, on the left (tabs, a filter). */
  children?: ReactNode
  /** Its buttons, on the right; under the rest on a phone. */
  actions: ReactNode
}

/** The row above a Setup section's list: its switches and its add buttons. The section's title is the page's. */
export function SetupToolbar({ children, actions }: SetupToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
      <div className="ml-auto flex flex-wrap gap-2">{actions}</div>
    </div>
  )
}
