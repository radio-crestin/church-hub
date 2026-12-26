import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

import { isDemoPage, whenVisitorReachesForDemo } from '~/features/demo'
import { getLastSettingsSection } from '~/features/settings'
import { useLibraryLoadingKnown } from '~/features/sync'
import { usePermissions } from '~/provider/permissions-provider'
import { useSidebarMenuItems } from '~/ui/sidebar/use-sidebar-menu-items'
import { yieldToIdle } from '~/utils/async-utils'
import { createLogger } from '~/utils/logger'
import { sidebarDestination } from '../service/sidebarDestination'

const logger = createLogger('app:page-warmup')

/**
 * Once the app is idle, loads every sidebar page ahead of its first visit,
 * one at a time: its code, its texts and its first screen's data (each
 * page's route loader), so a click on it shows it whole in its first frame.
 * Never while the app's database still fills in (a browser's first sync, a
 * Bible's seed): that comes first. In the landing page's frame, once the
 * visitor reaches for the demo: who only reads that page needs no other.
 */
export function useWarmPagesWhenIdle() {
  const router = useRouter()
  const { isLoading: permissionsLoading, hasPermission } = usePermissions()
  const menuItems = useSidebarMenuItems()
  const libraryLoading = useLibraryLoadingKnown()
  const warmed = useRef(false)

  const libraryReady =
    libraryLoading !== null &&
    !libraryLoading.church &&
    !libraryLoading.songs &&
    !libraryLoading.bible
  const ready = !permissionsLoading && libraryReady && menuItems.length > 0

  useEffect(() => {
    if (!ready || warmed.current) return
    warmed.current = true
    const pages = menuItems
      .filter((item) => !item.isCustom)
      .map((item) => item.to)
    // Settings opens on the section open last (its index page sends it on).
    if (hasPermission('settings.view')) {
      pages.push(
        '/settings',
        getLastSettingsSection() ?? '/settings/appearance',
      )
    }
    // The layout lives as long as the app: nothing to stop on unmount.
    void (async () => {
      if (isDemoPage()) await whenVisitorReachesForDemo()
      for (const to of pages) {
        await yieldToIdle(1000)
        await router
          .preloadRoute(sidebarDestination(to))
          .catch((error: unknown) => logger.warn(`Warming ${to} failed`, error))
      }
    })()
  }, [ready, menuItems, hasPermission, router])
}
