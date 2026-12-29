import { Link, useLocation } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { isAtOrBelow } from '../registry'

interface SettingsNavItemProps {
  icon?: LucideIcon
  label: string
  to: string
  /** Its search params, for a page that opens its parts by them (Mixing's Routing & FX). */
  search?: Record<string, string>
  /** Highlighted only on `to` itself, not on the pages below it. */
  exact?: boolean
  /** Whether it is the page open, when the path alone can't tell. */
  active?: boolean
  /** Shown at the row's right end, e.g. a status dot. */
  trailing?: ReactNode
  testId?: string
}

/**
 * A single leaf link in a settings rail. Mirrors the app sidebar item
 * active/inactive styling for visual consistency; 44px tall on a phone.
 */
export function SettingsNavItem({
  icon: Icon,
  label,
  to,
  search,
  exact,
  active,
  trailing,
  testId,
}: SettingsNavItemProps) {
  const { pathname } = useLocation()
  const isActive =
    active ?? (exact ? pathname === to : isAtOrBelow(pathname, to))

  return (
    <Link
      to={to}
      search={search}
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
