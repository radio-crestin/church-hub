import { useEffect } from 'react'

import { useMonitors } from './useMonitors'
import { useScreens } from './useScreens'
import { createLogger } from '../../../utils/logger'
import type { Screen } from '../types'
import { opensDisplayWindows } from '../utils/openDisplayWindow'
import {
  followDisplays,
  OPEN_SCREEN_EVENT,
  openDisplayWindow,
} from '../utils/screenWindows'

const logger = createLogger('app:screen')

/** How often to look for a display unplugged or plugged back in. */
const CHECK_EVERY_MS = 3000

/**
 * Keeps each open screen on the displays chosen for it: as they are unplugged
 * and come back, and as the choice changes. Also opens the screens the app's
 * other windows ask for.
 */
export function useFollowDisplays(): void {
  const isOpener = opensDisplayWindows()
  const { data: screens } = useScreens({ enabled: isOpener })
  const isAnyUp = isOpener && !!screens?.some((screen) => screen.isActive)
  const { dataUpdatedAt: checkedAt } = useMonitors({
    checkEvery: isAnyUp ? CHECK_EVERY_MS : undefined,
  })

  // At every check, not only when the list of displays differs from the last:
  // one that went and came back in between has lost its window.
  useEffect(() => {
    if (!isAnyUp || !screens || !checkedAt) return
    followDisplays(screens).catch((error) => {
      logger.error('Failed to follow the displays:', error)
    })
  }, [isAnyUp, screens, checkedAt])

  useEffect(() => {
    if (!isOpener) return
    const listening = import('@tauri-apps/api/event').then(({ listen }) =>
      listen<Screen>(OPEN_SCREEN_EVENT, ({ payload }) => {
        void openDisplayWindow(payload)
      }),
    )
    return () => {
      void listening.then((stop) => stop())
    }
  }, [isOpener])
}
