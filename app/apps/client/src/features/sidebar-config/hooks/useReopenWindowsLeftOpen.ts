import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect } from 'react'

import { createLogger } from '~/utils/logger'
import { reopenWindowsLeftOpen } from '../service'
import { hasPageWebviews } from '../utils/hasPageWebviews'

const logger = createLogger('app:pageWindow')

/** As the desktop app starts, opens the page windows that were open when it was closed. */
export function useReopenWindowsLeftOpen(): void {
  useEffect(() => {
    if (!hasPageWebviews() || getCurrentWindow().label !== 'main') return
    reopenWindowsLeftOpen().catch((error) => {
      logger.error('Opening the windows left open failed', error)
    })
  }, [])
}
