import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import { isPlainClick } from './isPlainClick'
import { useKioskSettings } from '../../features/kiosk'
import { useOpenSection } from '../../features/navigation/hooks/useOpenSection'
import { hideAllCustomPageWebviews } from '../../features/sidebar-config'

/**
 * What a click on a page link in the sidebar (or the phone's tab bar) does on
 * top of following the link: custom page webviews are hidden, the page opens
 * as it was left (useOpenSection), and kiosk opens its configured startup page.
 */
export function useSidebarItemClick() {
  const navigate = useNavigate()
  const { data: kioskSettings } = useKioskSettings()
  const openSection = useOpenSection()

  return useCallback(
    (destinationPath: string, e?: React.MouseEvent<HTMLAnchorElement>) => {
      // If navigating to a non-custom-page, hide ALL custom page webviews
      if (!destinationPath.startsWith('/custom-page/')) {
        void hideAllCustomPageWebviews()
      }

      // Handle kiosk navigation - go to configured startup page instead of /kiosk
      if (destinationPath === '/kiosk' && kioskSettings?.enabled) {
        e?.preventDefault()
        const { startupPage } = kioskSettings
        if (startupPage.type === 'screen') {
          navigate({ to: `/screen/${startupPage.screenId}` })
        } else {
          navigate({ to: startupPage.path })
        }
        return
      }

      if (isPlainClick(e) && openSection(destinationPath)) e?.preventDefault()
    },
    [kioskSettings, navigate, openSection],
  )
}
