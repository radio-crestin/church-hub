import { useLocation, useSearch } from '@tanstack/react-router'

import type { MixingView } from '../types'
import { DEFAULT_MIXING_VIEW, isMixingView } from '../utils/isMixingView'

/** The Mixing view on screen; null on any other page (the Monitor's too). */
export function useCurrentMixingView(): MixingView | null {
  const { pathname } = useLocation()
  const search = useSearch({ strict: false }) as { view?: unknown }
  if (pathname !== '/mixing' && pathname !== '/mixing/') return null
  return isMixingView(search.view) ? search.view : DEFAULT_MIXING_VIEW
}
