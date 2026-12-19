import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import { enterFullscreen } from '~/features/shared-screens/viewer/fullscreen'
import { createLogger } from '~/utils/logger'

const logger = createLogger('presentation:open-screen-here')

/**
 * Opens a screen on this device, full screen where the browser allows it
 * (asked inside the tap, as browsers require; an iPhone shows it filling
 * the page instead). It follows the projector as the real screen does,
 * watch only.
 */
export function useOpenScreenHere(): (screenId: number) => void {
  const navigate = useNavigate()
  return useCallback(
    (screenId: number) => {
      enterFullscreen(document.documentElement).catch((error: unknown) =>
        logger.warn('Full screen refused', error),
      )
      void navigate({
        to: '/screen/$screenId',
        params: { screenId: String(screenId) },
        search: { watch: true },
      })
    },
    [navigate],
  )
}
