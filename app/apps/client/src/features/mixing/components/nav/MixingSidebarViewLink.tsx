import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { MIXING_VIEW_ICONS } from './mixingViewIcons'
import type { MixingView } from '../../types'
import { DEFAULT_MIXING_VIEW, MIXING_VIEWS } from '../../utils/isMixingView'

interface MixingSidebarViewLinkProps {
  view: MixingView
  isCurrent: boolean
  /** The sidebar shows icons only: so does this row, named on hover. */
  isCollapsed: boolean
  onNavigate: () => void
}

/** One of Mixing's views in the sidebar, its text in line with the pages' labels; the current one is selected. */
export function MixingSidebarViewLink({
  view,
  isCurrent,
  isCollapsed,
  onNavigate,
}: MixingSidebarViewLinkProps) {
  const { t } = useTranslation('sidebar')
  const Icon = MIXING_VIEW_ICONS[view]
  const name = t(`mixingViews.${view}`)
  return (
    <Link
      to="/mixing"
      search={view === DEFAULT_MIXING_VIEW ? {} : { view }}
      // Marked current by the view alone: a layer or a section open in it doesn't count.
      activeOptions={{ exact: true }}
      aria-current={isCurrent ? 'page' : undefined}
      aria-keyshortcuts={String(MIXING_VIEWS.indexOf(view) + 1)}
      data-submenu-row
      data-current={isCurrent}
      data-testid={`sidebar-mixing-view-${view}`}
      data-tooltip={isCollapsed ? name : undefined}
      onClick={onNavigate}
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
