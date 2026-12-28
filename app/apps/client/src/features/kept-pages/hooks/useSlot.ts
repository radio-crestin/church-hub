import { useCallback, useState } from 'react'

import { useKeptPage } from './useKeptPage'

/**
 * A place other components draw in (createPagePortal), and the `ref` of its
 * element. React clears refs when it hides a page; the place stays, so what is
 * drawn there comes back with the page, not a moment after it.
 */
export function useSlot() {
  const page = useKeptPage()
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const ref = useCallback(
    (element: HTMLElement | null) => {
      const isHiding = page !== null && !page.isShown
      if (element || !isHiding) setSlot(element)
    },
    [page],
  )
  return [slot, ref] as const
}
