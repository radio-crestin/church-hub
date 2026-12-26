import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import { usePathname } from '~/hooks/usePathname'
import { useKioskSettings } from '../../features/kiosk'
import { hideAllCustomPageWebviews } from '../../features/sidebar-config'
import { useOpenSongsSection } from '../../features/songs/hooks'

/** Cmd/Ctrl/Shift-click keeps the browser's own meaning (a new tab or window). */
const isPlainClick = (e?: React.MouseEvent<HTMLAnchorElement>) =>
  !e || !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)

/**
 * What a click on a page link in the sidebar (or the phone's tab bar) does on
 * top of following the link: custom page webviews are hidden, Songs reopens
 * the song last open there, and kiosk opens its configured startup page.
 * Bible and Programs need nothing here: opened bare, their routes reopen the
 * chapter or program last open there.
 */
export function useSidebarItemClick() {
  const pathname = usePathname()
  const navigate = useNavigate()
  const { data: kioskSettings } = useKioskSettings()
  const openSongsSection = useOpenSongsSection()

  return useCallback(
    (destinationPath: string, e?: React.MouseEvent<HTMLAnchorElement>) => {
      // If navigating to a non-custom-page, hide ALL custom page webviews
      if (!destinationPath.startsWith('/custom-page/')) {
        void hideAllCustomPageWebviews()
      }

      if (
        destinationPath === '/songs' &&
        isPlainClick(e) &&
        openSongsSection(pathname)
      ) {
        e?.preventDefault()
        return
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
      }
    },
    [kioskSettings, navigate, openSongsSection, pathname],
  )
}
