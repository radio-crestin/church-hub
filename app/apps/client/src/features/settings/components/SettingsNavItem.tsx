import { Link, useLocation } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { isAtOrBelow } from '../registry'

interface SettingsNavItemProps {
  icon?: LucideIcon
  label: string
  to: string
  /** Highlighted only on `to` itself, not on the pages below it. */
  exact?: boolean
  /** Shown at the row's right end, e.g. a status dot. */
  trailing?: ReactNode
  testId?: string
}

/**
 * A single leaf link in the settings rail. Mirrors the app sidebar item
 * active/inactive styling for visual consistency.
 */
export function SettingsNavItem({
  icon: Icon,
  label,
  to,
  exact,
  trailing,
  testId,
}: SettingsNavItemProps) {
  const { pathname } = useLocation()
  const isActive = exact ? pathname === to : isAtOrBelow(pathname, to)

  return (
    <Link
      to={to}
      data-testid={testId}
      aria-current={isActive ? 'page' : undefined}
      className={`flex h-8 touch:h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
        isActive
          ? 'bg-selected text-fg'
          : 'text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      {Icon && <Icon size={16} strokeWidth={1.5} className="flex-shrink-0" />}
      <span className="flex-1 truncate">{label}</span>
      {trailing}
    </Link>
  )
}
