import { useEffect, useState } from 'react'

/**
 * How many of a list's `count` slides to draw by now: none at first, then one
 * more at a time. Fitting the text of nine slides at once held the page for
 * 300 ms, before the editor they belong to could show.
 */
export function useDrawOneByOne(count: number): number {
  const [drawn, setDrawn] = useState(0)

  useEffect(() => {
    if (drawn >= count) return
    const timer = setTimeout(() => setDrawn(drawn + 1), 0)
    return () => clearTimeout(timer)
  }, [drawn, count])

  return drawn
}
