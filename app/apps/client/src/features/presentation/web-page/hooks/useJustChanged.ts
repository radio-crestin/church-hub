import { useEffect, useState } from 'react'

/**
 * Whether `value` changed less than `ms` ago, back to what it was included;
 * not when this mounts.
 */
export function useJustChanged<T extends string | boolean>(
  value: T,
  ms: number,
): boolean {
  const [last, setLast] = useState({ value, isFresh: false })
  // While rendering, so no frame shows the new value as an old one.
  if (last.value !== value) setLast({ value, isFresh: true })
  useEffect(() => {
    if (!last.isFresh) return
    const timer = setTimeout(
      () => setLast({ value: last.value, isFresh: false }),
      ms,
    )
    return () => clearTimeout(timer)
  }, [last, ms])
  return last.isFresh
}
