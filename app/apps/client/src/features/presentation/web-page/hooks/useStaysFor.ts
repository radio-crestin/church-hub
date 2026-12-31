import { useEffect, useState } from 'react'

/** `isOn`, and for `ms` after it no longer is. */
export function useStaysFor(isOn: boolean, ms: number): boolean {
  const [stays, setStays] = useState(isOn)
  useEffect(() => {
    if (isOn) return setStays(true)
    const timer = setTimeout(() => setStays(false), ms)
    return () => clearTimeout(timer)
  }, [isOn, ms])
  return isOn || stays
}
