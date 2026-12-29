import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect } from 'react'

import { createLogger } from '~/utils/logger'
import { openAskedWindows, reopenWindowsLeftOpen } from '../service'
import { hasPageWebviews } from '../utils/hasPageWebviews'

const logger = createLogger('app:pageWindow')

/** As the desktop app starts, opens the page windows that were open when it was closed, and from then on those its other windows ask for. */
export function useReopenWindowsLeftOpen(): void {
  useEffect(() => {
    if (!hasPageWebviews() || getCurrentWindow().label !== 'main') return
    reopenWindowsLeftOpen().catch((error) => {
      logger.error('Opening the windows left open failed', error)
    })
    const asked = openAskedWindows()
    return () => {
      void asked.then((stop) => stop())
    }
  }, [])
}
