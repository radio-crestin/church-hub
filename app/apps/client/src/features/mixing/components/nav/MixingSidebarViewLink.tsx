import { useTranslation } from 'react-i18next'

import { MixingSidebarRow } from './MixingSidebarRow'
import { MIXING_VIEW_ICONS } from './mixingViewIcons'
import type { MixingView } from '../../types'
import { DEFAULT_MIXING_VIEW, MIXING_VIEWS } from '../../utils/isMixingView'

interface MixingSidebarViewLinkProps {
  view: MixingView
  isCurrent: boolean
  isCollapsed: boolean
  onNavigate: () => void
}

/** One of Mixing's views in the sidebar. */
export function MixingSidebarViewLink({
  view,
  isCurrent,
  isCollapsed,
  onNavigate,
}: MixingSidebarViewLinkProps) {
  const { t } = useTranslation('sidebar')
  return (
    <MixingSidebarRow
      to="/mixing"
      search={view === DEFAULT_MIXING_VIEW ? {} : { view }}
      name={t(`mixingViews.${view}`)}
      icon={MIXING_VIEW_ICONS[view]}
      isCurrent={isCurrent}
      isCollapsed={isCollapsed}
      shortcut={String(MIXING_VIEWS.indexOf(view) + 1)}
      testId={`sidebar-mixing-view-${view}`}
      onClick={onNavigate}
    />
  )
}
