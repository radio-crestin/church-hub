import { Link, type LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

interface MixingSidebarRowProps {
  to: LinkProps['to']
  search?: LinkProps['search']
  name: string
  /** Shown in its place in a sidebar collapsed to icons. */
  icon: LucideIcon
  isCurrent: boolean
  /** The sidebar shows icons only: so does this row, named on hover. */
  isCollapsed: boolean
  /** The key that opens it. */
  shortcut?: string
  testId: string
  onClick: () => void
}

/** A row under Mixing in the sidebar, its text in line with the pages' labels; the current one is selected. */
export function MixingSidebarRow({
  to,
  search,
  name,
  icon: Icon,
  isCurrent,
  isCollapsed,
  shortcut,
  testId,
  onClick,
}: MixingSidebarRowProps) {
  return (
    <Link
      to={to}
      search={search}
      // Marked current by its page alone: what is open inside it doesn't count.
      activeOptions={{ exact: true }}
      aria-current={isCurrent ? 'page' : undefined}
      aria-keyshortcuts={shortcut}
      data-submenu-row
      data-current={isCurrent}
      data-testid={testId}
      data-tooltip={isCollapsed ? name : undefined}
      onClick={onClick}
      className={`flex h-11 shrink-0 items-center rounded-lg pr-3 pl-[42px] text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-8 ${
        isCollapsed ? 'md:justify-center md:px-0' : 'md:pr-2.5 md:pl-10'
      } ${
        isCurrent
          ? 'bg-selected text-fg'
          : 'text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      {isCollapsed && (
        <Icon
          aria-hidden="true"
          size={16}
          strokeWidth={1.5}
          className="hidden shrink-0 md:block"
        />
      )}
      <span className={isCollapsed ? 'truncate md:sr-only' : 'truncate'}>
        {name}
      </span>
    </Link>
  )
}
