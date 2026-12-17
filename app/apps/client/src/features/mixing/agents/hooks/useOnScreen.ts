import { type RefObject, useEffect, useState } from 'react'

import { useDocumentVisible } from '~/hooks/useDocumentVisible'
import { useWindowFocused } from '~/hooks/useWindowFocused'

/** Whether an element is on screen: in view, the page visible and its window focused (CH-259). */
export function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [inView, setInView] = useState(false)
  const visible = useDocumentVisible()
  const focused = useWindowFocused()

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry?.isIntersecting ?? false),
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])

  return inView && visible && focused
}
