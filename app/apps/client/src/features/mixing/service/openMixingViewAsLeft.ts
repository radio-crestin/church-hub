import type { AnyRouter } from '@tanstack/react-router'

import { leftAddressOf } from '~/features/kept-pages/service/leftAddressOf'
import { openAsLeft } from '~/features/navigation/service/openAsLeft'
import type { MixingView } from '../types'
import { DEFAULT_MIXING_VIEW } from '../utils/isMixingView'

/**
 * Opens one of Mixing's views with the section and the panels it was left on,
 * when Mixing was last left on it. Returns whether it did.
 */
export function openMixingViewAsLeft(
  router: AnyRouter,
  view: MixingView,
): boolean {
  const left = leftAddressOf('/mixing')
  if (left?.pathname !== '/mixing') return false
  const { view: leftView = DEFAULT_MIXING_VIEW } = left.search as {
    view?: MixingView
  }
  return leftView === view && openAsLeft(router, '/mixing')
}
