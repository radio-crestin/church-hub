import { useLocation, useMatch } from '@tanstack/react-router'
import { useRef } from 'react'

import { pageBefore, type TrailPage } from '../service/pageTrail'

const withoutEndSlash = (path: string) => path.replace(/\/$/, '')

/** The page Back leads to; null when the app opened on this one. */
export function usePageBefore(): TrailPage | null {
  const { pathname, state } = useLocation()
  const ownPathname = useMatch({ strict: false, select: (m) => m.pathname })
  const index = useRef(state.__TSR_index)
  // On its way out, a page still shows while the address is the next one's.
  if (withoutEndSlash(pathname) === withoutEndSlash(ownPathname)) {
    index.current = state.__TSR_index
  }
  return pageBefore(index.current)
}
