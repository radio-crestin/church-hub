import { ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SidebarItem } from '~/ui/sidebar/sidebar-item'
import { useSwitcherChurches } from '../../hooks/useSwitcherChurches'
import { rememberedSuperAdmin } from '../../service/superAdminHint'

interface AdminSidebarItemProps {
  isCollapsed: boolean
  isActive: boolean
  onClick: (event: React.MouseEvent<HTMLAnchorElement>) => void
}

/**
 * The sidebar's Admin row (the web app's admin page), for a Church Hub
 * super admin only: as the church menu's listing says once it asked,
 * else as the last one did (no call as the app starts). Only a
 * convenience: the backend refuses anyone else's calls.
 */
export function AdminSidebarItem({
  isCollapsed,
  isActive,
  onClick,
}: AdminSidebarItemProps) {
  const { t } = useTranslation('sidebar')
  const account = useSwitcherChurches('', false)
  const superAdmin = account.answered
    ? account.superAdmin
    : rememberedSuperAdmin()
  if (!superAdmin) return null
  return (
    <SidebarItem
      pageId="admin"
      icon={ShieldCheck}
      label={t('navigation.admin')}
      to="/admin"
      isCollapsed={isCollapsed}
      isActive={isActive}
      className="md:flex"
      onClick={onClick}
    />
  )
}
