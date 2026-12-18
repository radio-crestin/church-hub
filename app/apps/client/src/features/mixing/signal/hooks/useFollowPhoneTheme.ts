import { useEffect } from 'react'

const THEME_KEY = 'church-hub-theme'

/**
 * The signal page opens on a stranger's phone, where Church Hub has no theme
 * chosen: it takes the phone's own light or dark appearance and follows it.
 * A theme chosen in Church Hub on this browser still wins.
 */
export function useFollowPhoneTheme() {
  useEffect(() => {
    if (localStorage.getItem(THEME_KEY)) return
    const light = matchMedia('(prefers-color-scheme: light)')
    const show = () => {
      for (const element of [document.documentElement, document.body]) {
        element.classList.remove('light', 'dark')
        element.classList.add(light.matches ? 'light' : 'dark')
      }
    }
    show()
    light.addEventListener('change', show)
    return () => light.removeEventListener('change', show)
  }, [])
}
