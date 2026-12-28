import type { ParsedLocation } from '@tanstack/react-router'

import { holdsText } from './holdsText'
import { leftPages } from './leftPages'
import { isInSection } from '../utils/isInSection'

/**
 * Where a section of the menu (Songs: its list and its songs) was left, while
 * the page left there is still kept; undefined when it opens afresh. The one
 * with text not saved comes first: nothing else leads back to it. `isWanted`
 * narrows it to some of the section's pages.
 */
export function leftAddressOf(
  section: string,
  isWanted: typeof isInSection = isInSection,
): ParsedLocation | undefined {
  const pages = [...leftPages].filter(
    ({ address }) => address && isWanted(address.pathname, section),
  )
  const page = pages.findLast(holdsText) ?? pages.at(-1)
  return page?.address ?? undefined
}
