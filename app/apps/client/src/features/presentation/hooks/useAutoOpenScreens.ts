import { useEffect, useRef } from 'react'

import { useScreens } from './useScreens'
import { createLogger } from '../../../utils/logger'
import {
  openAllActiveScreens,
  opensDisplayWindows,
} from '../utils/openDisplayWindow'

const logger = createLogger('app:screen')

/**
 * Hook that automatically opens all active screens on app startup
 * Only runs once when screens are first loaded
 */
export function useAutoOpenScreens(): void {
  const { data: screens, isSuccess } = useScreens({
    enabled: opensDisplayWindows(),
  })
  const hasOpenedRef = useRef(false)

  useEffect(() => {
    // Only run once, only in the desktop app, and only after screens are loaded
    if (
      hasOpenedRef.current ||
      !isSuccess ||
      !screens ||
      !opensDisplayWindows()
    ) {
      return
    }

    hasOpenedRef.current = true

    // Open all active screens
    openAllActiveScreens(screens).catch((error) => {
      logger.error('Failed to auto-open screens:', error)
    })
  }, [screens, isSuccess])
}
