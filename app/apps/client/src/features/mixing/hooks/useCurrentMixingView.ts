import { useSearch } from '@tanstack/react-router'

import { usePathname } from '~/hooks/usePathname'
import type { MixingView } from '../types'
import { DEFAULT_MIXING_VIEW, isMixingView } from '../utils/isMixingView'

/** The Mixing view on screen; null on any other page (the Monitor's too). */
export function useCurrentMixingView(): MixingView | null {
  const pathname = usePathname()
  const view = useSearch({
    strict: false,
    select: (search: { view?: unknown }) => search.view,
  })
  if (pathname !== '/mixing' && pathname !== '/mixing/') return null
  return isMixingView(view) ? view : DEFAULT_MIXING_VIEW
}
