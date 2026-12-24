import { useEffect, useRef, useState } from 'react'

const HIDE_AFTER_MS = 3_000

/**
 * Whether the controls show: always while `pinned` (paused), else for a few
 * seconds after the last move, tap or key press.
 */
export function useControlsShown(pinned: boolean) {
  const [recent, setRecent] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hide = () => {
    clearTimeout(timer.current)
    setRecent(false)
  }
  const show = () => {
    clearTimeout(timer.current)
    setRecent(true)
    timer.current = setTimeout(() => setRecent(false), HIDE_AFTER_MS)
  }
  // Counted from when it starts playing, too.
  useEffect(() => {
    if (pinned) return
    timer.current = setTimeout(() => setRecent(false), HIDE_AFTER_MS)
    return () => clearTimeout(timer.current)
  }, [pinned])
  return { shown: pinned || recent, show, hide }
}
