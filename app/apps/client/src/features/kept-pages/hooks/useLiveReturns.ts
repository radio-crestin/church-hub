import { useContext } from 'react'

import { LiveReturnsContext } from '../context/LiveReturnsContext'

/**
 * Another number each time the page comes back to a projector that shows
 * something else by now: whoever reads it draws again in the page's first
 * frame. As a `key`, it starts a live picture over, so the old slide neither
 * shows nor fades out.
 */
export function useLiveReturns(): number {
  return useContext(LiveReturnsContext)
}
