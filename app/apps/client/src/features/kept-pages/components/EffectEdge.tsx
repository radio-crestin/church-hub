import { useEffect, useRef } from 'react'

interface EffectEdgeProps {
  onStart?: () => void
  onEnd?: () => void
}

/** LayoutEdge among the plain effects, while its page runs. */
export function EffectEdge({ onStart, onEnd }: EffectEdgeProps) {
  const calls = useRef({ onStart, onEnd })
  calls.current = { onStart, onEnd }
  useEffect(() => {
    calls.current.onStart?.()
    return () => calls.current.onEnd?.()
  }, [])
  return null
}
