import { useEffect, useState } from 'react'

/** Whether this page is on screen (not a hidden tab or a minimised window). */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(
    () => document.visibilityState === 'visible',
  )
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}
