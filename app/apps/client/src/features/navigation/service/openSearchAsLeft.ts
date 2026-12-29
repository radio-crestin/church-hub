import type { AnyRouter } from '@tanstack/react-router'

import { leftAddressOf } from '~/features/kept-pages/service/leftAddressOf'
import { reopenedState } from './reopenedState'

const isPage = (pathname: string, page: string) =>
  pathname.replace(/\/$/, '') === page

/**
 * Opens a section's own page, the one with its search (Songs' list, not a
 * song), as it was left. Returns whether it did: one not kept any more opens
 * afresh.
 */
export function openSearchAsLeft(router: AnyRouter, section: string): boolean {
  const address = leftAddressOf(section, isPage)
  if (!address) return false
  router.history.push(address.publicHref, reopenedState(address))
  return true
}
