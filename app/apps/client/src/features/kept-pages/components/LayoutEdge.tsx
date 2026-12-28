import { useLayoutEffect, useRef } from 'react'

interface LayoutEdgeProps {
  isOn: boolean
  onStart?: () => void
  onEnd?: () => void
}

/**
 * Runs `onStart` and `onEnd` among the layout effects of the components
 * beside it: before those after it, after those before it.
 */
export function LayoutEdge({ isOn, onStart, onEnd }: LayoutEdgeProps) {
  const calls = useRef({ onStart, onEnd })
  calls.current = { onStart, onEnd }
  useLayoutEffect(() => {
    if (!isOn) return
    calls.current.onStart?.()
    return () => calls.current.onEnd?.()
  }, [isOn])
  return null
}
