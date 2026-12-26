import { useEffect, useState } from 'react'

import { createLogger } from '../../../utils/logger'
import { windowLabelsOf } from '../utils/displayWindows'
import { isTauri } from '../utils/openDisplayWindow'

const logger = createLogger('app:screen')

/**
 * Whether this window leads its screen. A screen on several displays has a
 * window on each: one of them, the first, plays the videos' sound (the
 * computer has one output) and gives the previews their size. Anywhere else a
 * screen is shown, it leads.
 */
export function useLeadsScreen(screenId: number): boolean {
  const [leads, setLeads] = useState(!isTauri())

  useEffect(() => {
    if (!isTauri()) return
    let isGone = false

    const check = async () => {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const own = getCurrentWindow().label
      const labels = await windowLabelsOf(screenId)
      if (!isGone) setLeads(!labels.includes(own) || labels[0] === own)
    }
    const onChange = () => {
      check().catch((error) => {
        logger.error('Failed to see which window leads the screen:', error)
        if (!isGone) setLeads(true)
      })
    }

    onChange()
    const listening = import('@tauri-apps/api/event').then(
      ({ listen, TauriEvent }) =>
        Promise.all([
          listen(TauriEvent.WINDOW_CREATED, onChange),
          listen(TauriEvent.WINDOW_DESTROYED, onChange),
        ]),
    )
    return () => {
      isGone = true
      void listening.then((stops) => {
        for (const stop of stops) stop()
      })
    }
  }, [screenId])

  return leads
}
