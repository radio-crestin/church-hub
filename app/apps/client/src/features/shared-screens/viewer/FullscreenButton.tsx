import { Maximize, Minimize } from 'lucide-react'
import { type RefObject, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createLogger } from '~/utils/logger'
import {
  canFullscreen,
  enterFullscreen,
  exitFullscreen,
  FULLSCREEN_EVENTS,
  fullscreenElement,
} from './fullscreen'

const logger = createLogger('shared-screens:fullscreen')

/**
 * Full screen for the viewer (`target`), where the browser allows it: not
 * on an iPhone, which shows only a <video> full screen.
 */
export function FullscreenButton({
  target,
}: {
  target: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation('publicApp')
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    const follow = () => setIsFullscreen(fullscreenElement() !== null)
    for (const name of FULLSCREEN_EVENTS) {
      document.addEventListener(name, follow)
    }
    return () => {
      for (const name of FULLSCREEN_EVENTS) {
        document.removeEventListener(name, follow)
      }
    }
  }, [])

  if (!canFullscreen()) return null
  const label = t(isFullscreen ? 'watch.exitFullscreen' : 'watch.fullscreen')
  const toggle = () => {
    const element = target.current
    if (!element) return
    ;(isFullscreen ? exitFullscreen() : enterFullscreen(element)).catch(
      (error: unknown) => logger.warn('Full screen refused', error),
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-testid="shared-screen-fullscreen"
      className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      {isFullscreen ? (
        <Minimize size={16} strokeWidth={1.5} />
      ) : (
        <Maximize size={16} strokeWidth={1.5} />
      )}
    </button>
  )
}
