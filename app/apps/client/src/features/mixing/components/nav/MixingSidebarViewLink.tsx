import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import type { SidebarSubmenuVariant } from '~/ui/sidebar/sidebar-submenu-types'
import type { MixingView } from '../../types'
import { DEFAULT_MIXING_VIEW, MIXING_VIEWS } from '../../utils/isMixingView'

interface MixingSidebarViewLinkProps {
  view: MixingView
  isCurrent: boolean
  variant: SidebarSubmenuVariant
  onNavigate: () => void
}

const PLACE: Record<SidebarSubmenuVariant, string> = {
  // Under the Mixing row, its text in line with the row's label.
  inline: 'h-11 pr-3 pl-[42px] md:h-8 md:pr-2.5 md:pl-10',
  flyout: 'h-8 px-2.5',
}

/** One Mixing view in the sidebar's submenu; the current one is selected. */
export function MixingSidebarViewLink({
  view,
  isCurrent,
  variant,
  onNavigate,
}: MixingSidebarViewLinkProps) {
  const { t } = useTranslation('sidebar')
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
      onClick={onNavigate}
      className={`flex shrink-0 items-center rounded-lg text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus ${PLACE[variant]} ${
        isCurrent
          ? 'bg-selected text-fg'
          : 'text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      <span className="truncate">{t(`mixingViews.${view}`)}</span>
    </Link>
  )
}
