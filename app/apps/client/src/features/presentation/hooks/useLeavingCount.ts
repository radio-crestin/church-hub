import { useState } from 'react'

/**
 * How many slides have left so far, the `leaving` one included. It tells
 * apart two layers of one kind of slide: a song that comes back while it
 * still fades out is on the page twice (ScreenContentLayers).
 */
export function useLeavingCount(leaving: object | null): number {
  const [seen, setSeen] = useState({ leaving, count: 0 })
  if (seen.leaving === leaving) return seen.count
  // Derived during render, so the slide that starts to leave keeps its key.
  const count = seen.count + (leaving ? 1 : 0)
  setSeen({ leaving, count })
  return count
}
