import type { AnyRouter } from '@tanstack/react-router'

import { leftAddressOf } from '~/features/kept-pages/service/leftAddressOf'
import { isInSection } from '~/features/kept-pages/utils/isInSection'
import { reopenedState } from './reopenedState'

/**
 * Opens a page of the menu where it was left, while it is still kept ready
 * (KeptPages). Returns whether it did: a page not kept any more, or the one
 * already open, opens as its link says.
 */
export function openAsLeft(router: AnyRouter, section: string): boolean {
  if (isInSection(router.latestLocation.pathname, section)) return false
  const address = leftAddressOf(section)
  if (!address) return false
  router.history.push(address.publicHref, reopenedState(address))
  return true
}
