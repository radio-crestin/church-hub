import { type RefObject, useEffect, useState } from 'react'

import { createLogger } from '~/utils/logger'
import {
  hideWebPageSurface,
  showWebPageSurface,
} from '../service/webPageSurface'

const logger = createLogger('app:web-page:surface')

/**
 * In a desktop projector window, brings the web page itself over `ref`'s box
 * for as long as this is mounted, following the box as it moves or resizes.
 * Returns whether it is there; null until the app has said, false when another
 * window holds the page (this one shows its live picture).
 */
export function useWebPageSurface(
  ref: RefObject<HTMLElement | null>,
  page: string,
  enabled: boolean,
): boolean | null {
  const [isHere, setIsHere] = useState<boolean | null>(null)

  useEffect(() => {
    const element = ref.current
    if (!enabled || !element) return
    let active = true
    let frame = 0
    const place = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        showWebPageSurface(page, element)
          .then((shown) => {
            // Taken off while it was coming up.
            if (!active) return void hideWebPageSurface(page)
            setIsHere(shown)
          })
          .catch((error) => {
            logger.warn('The web page did not come up here', error)
            if (active) setIsHere(false)
          })
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(element)
    return () => {
      active = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      setIsHere(null)
      hideWebPageSurface(page).catch((error) =>
        logger.warn('The web page did not go under', error),
      )
    }
  }, [ref, page, enabled])

  return enabled ? isHere : false
}
