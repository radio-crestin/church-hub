import { useEffect, useState } from 'react'

/** Changes each time the page switches between light and dark (`dark` on <html>), so colours read from tokens follow. */
export function useThemeVersion(): number {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const root = document.documentElement
    let dark = root.classList.contains('dark')
    const observer = new MutationObserver(() => {
      const now = root.classList.contains('dark')
      if (now !== dark) {
        dark = now
        setVersion((value) => value + 1)
      }
    })
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return version
}
