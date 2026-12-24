import { useEffect, useState } from 'react'

import { useDocumentVisible } from '~/hooks/useDocumentVisible'

/** Now, updated each minute while the page is visible, so the Changes view's right edge follows the clock. A local tick, nothing sent. */
export function useMinuteClock(): number {
  const [now, setNow] = useState(Date.now)
  const visible = useDocumentVisible()

  useEffect(() => {
    if (!visible) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [visible])

  return now
}
