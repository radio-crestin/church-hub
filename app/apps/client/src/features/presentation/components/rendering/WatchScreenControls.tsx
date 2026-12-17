import { useNavigate } from '@tanstack/react-router'
import { Maximize, Minimize, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  canFullscreen,
  enterFullscreen,
  exitFullscreen,
  fullscreenElement,
} from '~/features/shared-screens/viewer/fullscreen'
import { useIsFullscreen } from '~/features/shared-screens/viewer/useIsFullscreen'
import { createLogger } from '~/utils/logger'

const logger = createLogger('presentation:watch-screen')

const BUTTON_CLASS =
  'p-2 rounded-lg bg-black/50 hover:bg-black/70 text-white transition-colors'

/**
 * A screen opened on someone's own device (OpenScreenMenu): full screen on
 * and off, where the browser allows it, and the way back to the app.
 */
export function WatchScreenControls() {
  const { t } = useTranslation('presentation')
  const navigate = useNavigate()
  const isFullscreen = useIsFullscreen()

  const toggleFullscreen = () => {
    const change = isFullscreen
      ? exitFullscreen()
      : enterFullscreen(document.documentElement)
    change.catch((error: unknown) => logger.warn('Full screen refused', error))
  }

  const close = () => {
    if (fullscreenElement()) {
      exitFullscreen().catch((error: unknown) =>
        logger.warn('Leaving full screen failed', error),
      )
    }
    if (window.history.length > 1) window.history.back()
    else void navigate({ to: '/present' })
  }

  const fullscreenLabel = t(
    isFullscreen ? 'displayControls.exitFull' : 'displayControls.enterFull',
  )
  return (
    <>
      {canFullscreen() && (
        <button
          type="button"
          onClick={toggleFullscreen}
          className={BUTTON_CLASS}
          aria-label={fullscreenLabel}
          title={fullscreenLabel}
          data-testid="watch-screen-fullscreen"
        >
          {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
        </button>
      )}
      <button
        type="button"
        onClick={close}
        className={BUTTON_CLASS}
        aria-label={t('openScreen.close')}
        title={t('openScreen.close')}
        data-testid="watch-screen-close"
      >
        <X size={20} />
      </button>
    </>
  )
}
