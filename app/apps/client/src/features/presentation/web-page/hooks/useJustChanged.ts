import { useEffect, useState } from 'react'

/** Whether `value` changed less than `ms` ago; not when this mounts. */
export function useJustChanged<T extends string | boolean>(
  value: T,
  ms: number,
): boolean {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (settled === value) return
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [settled, value, ms])
  return settled !== value
}
