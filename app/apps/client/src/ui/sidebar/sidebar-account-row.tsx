import { isPhoneDemo, isWebApp } from '~/config'
import { CurrentUserButton } from '../../features/auth'
import { PhoneDemoRow } from '../../features/phone-start'
import { ChurchMenu } from '../../features/public-app/components/church-menu/ChurchMenu'

/**
 * The sidebar's last row. The web app: its church and Google account (sign
 * in, switch, join, leave). The phone's demo church: the way back to its
 * first screen. Elsewhere: the current user (switch, log out).
 */
export function SidebarAccountRow({ isCollapsed }: { isCollapsed: boolean }) {
  if (isWebApp) return <ChurchMenu isCollapsed={isCollapsed} />
  if (isPhoneDemo()) return <PhoneDemoRow isCollapsed={isCollapsed} />
  return <CurrentUserButton isCollapsed={isCollapsed} />
}
