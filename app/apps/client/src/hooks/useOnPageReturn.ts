import { useEffect, useRef } from 'react'

/**
 * Runs `run` each time the component's page comes back after it was hidden
 * (features/kept-pages), before the effects below it; never when it opens.
 */
export function useOnPageReturn(run: () => void) {
  const latest = useRef(run)
  latest.current = run
  const isOpen = useRef(false)
  useEffect(() => {
    if (isOpen.current) latest.current()
    isOpen.current = true
  }, [])
}
