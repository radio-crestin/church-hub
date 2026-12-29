import { useTranslation } from 'react-i18next'

import {
  useSidebarConfig,
  useSidebarItemChanges,
} from '~/features/sidebar-config'
import { openLastingWindow } from '~/features/sidebar-config/service'
import { hasPageWebviews } from '~/features/sidebar-config/utils/hasPageWebviews'
import { usePermissions } from '~/provider/permissions-provider'
import { canOpenPageWindows } from '~/ui/sidebar/canOpenPageWindows'
import { useOpenPageInWindow } from '~/ui/sidebar/useOpenPageInWindow'
import type { MixingView } from '../../types'
import { tabTarget } from '../utils/tabTarget'

/**
 * Mixer's tabs in windows of their own. In the desktop app one left open comes
 * back when the app starts again. Whether a tab always opens in a window is
 * the church's choice, kept with the sidebar's, for who may edit settings.
 * `canOpen` is false on a phone, which has no windows.
 */
export function useTabWindows() {
  const { t } = useTranslation('mixing')
  const { config } = useSidebarConfig()
  const { setAlwaysInWindow } = useSidebarItemChanges()
  const { hasPermission } = usePermissions()
  const openPage = useOpenPageInWindow()
  const canOpen = canOpenPageWindows()

  const targetOf = (view: MixingView) =>
    tabTarget(view, `${t('title')} · ${t(`tabs.names.${view}`)}`, config)

  return {
    canOpen,
    canChooseAlways: canOpen && hasPermission('settings.edit'),
    isAlways: (view: MixingView) =>
      canOpen && !!targetOf(view).nativeWindowSettings?.forceNativeWindow,
    setAlways: (view: MixingView, always: boolean) =>
      setAlwaysInWindow(targetOf(view).pageId, always),
    open: async (view: MixingView) => {
      const page = targetOf(view)
      if (hasPageWebviews()) await openLastingWindow(page)
      else await openPage(page)
    },
  }
}

export type TabWindows = ReturnType<typeof useTabWindows>
