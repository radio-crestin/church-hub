import { useTranslation } from 'react-i18next'

import {
  SidebarItemWithSubmenu,
  type SidebarItemWithSubmenuProps,
} from '~/ui/sidebar/sidebar-item-with-submenu'
import { useCurrentMixingView } from '../../hooks/useCurrentMixingView'

type MixingSidebarItemProps = Omit<
  SidebarItemWithSubmenuProps,
  'submenuLabel' | 'hasCurrentRow'
>

/** Mixing in the sidebar, with the arrow that opens its views (`MixingSidebarSubmenu`). */
export function MixingSidebarItem(props: MixingSidebarItemProps) {
  const { t } = useTranslation('sidebar')
  return (
    <SidebarItemWithSubmenu
      {...props}
      submenuLabel={t('mixingViews.label')}
      hasCurrentRow={useCurrentMixingView() !== null}
    />
  )
}
