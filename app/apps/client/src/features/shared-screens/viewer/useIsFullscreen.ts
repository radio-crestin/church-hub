import { useEffect, useState } from 'react'

import { FULLSCREEN_EVENTS, fullscreenElement } from './fullscreen'

/** Whether the page shows something full screen now, following it. */
export function useIsFullscreen(): boolean {
  const [isFullscreen, setIsFullscreen] = useState(
    () => fullscreenElement() !== null,
  )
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
  return isFullscreen
}
