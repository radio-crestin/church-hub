import type { ParsedLocation } from '@tanstack/react-router'

import { holdsText } from './holdsText'
import { leftPages } from './leftPages'
import { shownPage } from './shownPage'
import { isInSection } from '../utils/isInSection'

/**
 * Where a section of the menu (Songs: its list and its songs) was left, while
 * the page left there is still kept; undefined when it opens afresh. The one
 * with text not saved comes first: nothing else leads back to it. One just
 * left counts already while it shows, until the next page can be drawn.
 * `isWanted` narrows it to some of the section's pages.
 */
export function leftAddressOf(
  section: string,
  isWanted: typeof isInSection = isInSection,
): ParsedLocation | undefined {
  const { current } = shownPage
  const pages = (current ? [...leftPages, current] : [...leftPages]).filter(
    ({ address, isDiscarded }) =>
      address && !isDiscarded && isWanted(address.pathname, section),
  )
  const page = pages.findLast(holdsText) ?? pages.at(-1)
  return page?.address ?? undefined
}
