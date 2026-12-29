import { Link, useRouter } from '@tanstack/react-router'
import type { HTMLAttributes } from 'react'

import { isPlainClick } from '~/ui/sidebar/isPlainClick'
import type { SidebarPageTarget } from '~/ui/sidebar/openPageElsewhere'
import { useSidebarLinkHandlers } from '~/ui/sidebar/use-sidebar-link-handlers'
import { MIXING_VIEW_ICONS } from './mixingViewIcons'
import { openMixingViewAsLeft } from '../../service/openMixingViewAsLeft'
import type { MixingView } from '../../types'
import { DEFAULT_MIXING_VIEW, MIXING_VIEWS } from '../../utils/isMixingView'

interface MixingSidebarViewLinkProps {
  view: MixingView
  name: string
  /** What opens in a window of its own. */
  target: SidebarPageTarget
  /** Opens its right-click menu (right-click, long press, Menu key). */
  menuTriggerProps: HTMLAttributes<HTMLElement>
  isCurrent: boolean
  /** The sidebar shows icons only: so does this row, named on hover. */
  isCollapsed: boolean
  onNavigate: () => void
}

/** One of Mixing's views in the sidebar, its text in line with the pages' labels; the current one is selected. */
export function MixingSidebarViewLink({
  view,
  name,
  target,
  menuTriggerProps,
  isCurrent,
  isCollapsed,
  onNavigate,
}: MixingSidebarViewLinkProps) {
  const router = useRouter()
  const linkHandlers = useSidebarLinkHandlers(target, (event) => {
    if (isPlainClick(event) && openMixingViewAsLeft(router, view)) {
      event.preventDefault()
    }
    onNavigate()
  })
  const Icon = MIXING_VIEW_ICONS[view]
  return (
    <Link
      to="/mixing"
      search={view === DEFAULT_MIXING_VIEW ? {} : { view }}
      {...menuTriggerProps}
      // Marked current by the view alone: a layer or a section open in it doesn't count.
      activeOptions={{ exact: true }}
      aria-current={isCurrent ? 'page' : undefined}
      aria-keyshortcuts={String(MIXING_VIEWS.indexOf(view) + 1)}
      data-submenu-row
      data-current={isCurrent}
      data-testid={`sidebar-mixing-view-${view}`}
      data-tooltip={isCollapsed ? name : undefined}
      {...linkHandlers}
      className={`flex h-11 shrink-0 items-center rounded-lg [-webkit-touch-callout:none] pr-3 pl-[42px] text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus md:h-8 ${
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
