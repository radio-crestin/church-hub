import { useEffect, useRef } from 'react'

import { usePresentationState } from './usePresentationState'
import { useScreens } from './useScreens'
import { createLogger } from '../../../utils/logger'
import type { PresentationState } from '../types'
import {
  opensDisplayWindows,
  reclaimControlWindowFocus,
} from '../utils/openDisplayWindow'
import { reopenMissingActiveScreens } from '../utils/screenWindows'

const logger = createLogger('app:screen')

function shouldReopen(state: PresentationState): boolean {
  // Don't reopen while the presentation is hidden (e.g. just after Escape).
  // The user-triggered Escape close stays closed until they actively present
  // again (Enter / clicking a slide flips isHidden back to false).
  if (state.isHidden) return false
  return state.currentSongSlideId !== null || state.temporaryContent !== null
}

/**
 * Re-opens any active screen window the user manually closed (clicked X) the
 * next time content is presented. Screen rows keep `isActive: true` after a
 * manual close, so the WebSocket broadcast lands on a dead window — without
 * this hook, the user had to toggle the screen off/on in settings to recover.
 */
export function useReopenScreensOnPresentation(): void {
  const { data: screens } = useScreens({ enabled: opensDisplayWindows() })
  const { data: presentationState } = usePresentationState()
  const hasInitializedRef = useRef(false)

  useEffect(() => {
    if (!opensDisplayWindows() || !screens || !presentationState) return

    // Skip the first observation; useAutoOpenScreens handles initial startup.
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true
      return
    }

    if (!shouldReopen(presentationState)) return

    reopenMissingActiveScreens(screens)
      .then((reopened) => {
        // Keep the keyboard live in the control window after presenting (the
        // projector grabs focus when it appears). Multi-monitor only, and only
        // when a window actually came up: every presentation change lands here
        // — including ones the operator did not cause, from a remote, a
        // footswitch or another client — so an unconditional re-focus would
        // pull the app in front of whatever they are working in.
        if (reopened > 0) void reclaimControlWindowFocus()
      })
      .catch((error) => {
        logger.error(
          'Failed to reopen screen windows on presentation change:',
          error,
        )
      })
  }, [presentationState, screens])
}
