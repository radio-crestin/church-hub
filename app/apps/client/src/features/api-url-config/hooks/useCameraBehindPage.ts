import { useEffect } from 'react'

/**
 * While mounted, the page lets the camera show through: the scanner draws
 * it behind the webview, so the page's background goes clear and all but
 * the camera screen (`data-camera-screen`) hides (`camera-live`, styles.css).
 */
export function useCameraBehindPage() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('camera-live')
    return () => root.classList.remove('camera-live')
  }, [])
}
