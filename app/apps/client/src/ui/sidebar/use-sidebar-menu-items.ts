import { useTranslation } from 'react-i18next'

import {
  useResolvedSidebarItems,
  useSidebarConfig,
} from '../../features/sidebar-config'
import { BUILTIN_ITEMS } from '../../features/sidebar-config/constants'
import { withSettingsPlaced } from '../../features/sidebar-config/utils/withSettingsPlaced'
import type { Permission } from '../../features/users/types'
import { usePermissions } from '../../provider/permissions-provider'

/**
 * The pages the sidebar lists, in the operator's order, that this user may
 * open. Settings is no page of that order: it is always right below Mixing.
 * Kiosk is left out: the sidebar draws it under the pages.
 */
export function useSidebarMenuItems() {
  const { t } = useTranslation()
  const { hasPermission } = usePermissions()
  const { config, isLoading } = useSidebarConfig()
  const resolvedItems = useResolvedSidebarItems(config?.items)

  const pages = resolvedItems.filter((item) => {
    if (item.id === 'settings' || item.id === 'kiosk') {
      return false
    }
    // Custom pages: check dynamic permission
    if (item.isCustom) {
      return hasPermission(item.permission as Permission)
    }
    // Built-in items: check their permission
    return item.permission ? hasPermission(item.permission) : true
  })
  // Not before the others are known, or it would jump down as they come.
  if (isLoading || !hasPermission('settings.view')) return pages

  const { id, icon, labelKey, to, permission } = BUILTIN_ITEMS.settings
  return withSettingsPlaced(pages, {
    id,
    icon,
    label: t(labelKey),
    to,
    permission,
    isCustom: false,
  })
}
