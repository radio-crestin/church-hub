import { useTranslation } from 'react-i18next'

import { SidebarItemWithSubmenu } from '~/ui/sidebar/sidebar-item-with-submenu'
import type { SidebarItemWithSubmenuProps } from '~/ui/sidebar/sidebar-submenu-types'
import { MixingSidebarViews } from './MixingSidebarViews'
import { useCurrentMixingView } from '../../hooks/useCurrentMixingView'

type MixingSidebarItemProps = Omit<
  SidebarItemWithSubmenuProps,
  'submenuLabel' | 'hasCurrentRow' | 'renderRows'
>

/** Mixing in the sidebar, its views in a submenu under it: one place to switch them. */
export function MixingSidebarItem(props: MixingSidebarItemProps) {
  const { t } = useTranslation('sidebar')
  const current = useCurrentMixingView()
  return (
    <SidebarItemWithSubmenu
      {...props}
      submenuLabel={t('mixingViews.label')}
      hasCurrentRow={current !== null}
      renderRows={(variant, onNavigate) => (
        <MixingSidebarViews variant={variant} onNavigate={onNavigate} />
      )}
    />
  )
}
