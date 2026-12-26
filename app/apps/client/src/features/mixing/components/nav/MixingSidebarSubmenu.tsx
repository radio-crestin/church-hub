import { Cog } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { SidebarSubmenu } from '~/ui/sidebar/sidebar-submenu'
import { MixingSidebarRow } from './MixingSidebarRow'
import { MixingSidebarViewLink } from './MixingSidebarViewLink'
import { useCurrentMixingView } from '../../hooks/useCurrentMixingView'
import { useVisibleMixingViews } from '../../hooks/useVisibleMixingViews'

interface MixingSidebarSubmenuProps
  extends Omit<ComponentProps<typeof SidebarSubmenu>, 'label' | 'children'> {
  /** A view was followed: the phone's menu closes. */
  onNavigate: () => void
}

/** Mixing's views in the sidebar, in their order (the keys 1-7), and the way to its settings: one place to switch them. */
export function MixingSidebarSubmenu({
  onNavigate,
  ...submenu
}: MixingSidebarSubmenuProps) {
  const { t } = useTranslation('sidebar')
  const current = useCurrentMixingView()
  const views = useVisibleMixingViews(current ?? undefined)
  return (
    <SidebarSubmenu {...submenu} label={t('mixingViews.label')}>
      {views.map((view) => (
        <MixingSidebarViewLink
          key={view}
          view={view}
          isCurrent={view === current}
          isCollapsed={submenu.isCollapsed}
          onNavigate={onNavigate}
        />
      ))}
      <MixingSidebarRow
        name={t('mixingViews.settings')}
        icon={Cog}
        isCurrent={false}
        isCollapsed={submenu.isCollapsed}
        testId="sidebar-mixing-settings"
        to="/settings/mixing"
        onClick={onNavigate}
      />
    </SidebarSubmenu>
  )
}
