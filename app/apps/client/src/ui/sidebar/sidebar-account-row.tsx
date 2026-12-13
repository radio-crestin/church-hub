import { isWebApp, phoneServerMode } from '~/config'
import { CurrentUserButton } from '../../features/auth'
import { PhoneModeRow } from '../../features/phone-start'
import { ChurchMenu } from '../../features/public-app/components/church-menu/ChurchMenu'

/**
 * The sidebar's last row. The web app: its church and Google account (sign
 * in, switch, join, leave). A phone with no church computer: how it is used,
 * and the way back to its first screen. Elsewhere: the current user (switch,
 * log out).
 */
export function SidebarAccountRow({ isCollapsed }: { isCollapsed: boolean }) {
  if (isWebApp) return <ChurchMenu isCollapsed={isCollapsed} />
  const phoneMode = phoneServerMode()
  if (phoneMode)
    return <PhoneModeRow mode={phoneMode} isCollapsed={isCollapsed} />
  return <CurrentUserButton isCollapsed={isCollapsed} />
}
