import type { ParsedLocation } from '@tanstack/react-router'

import { leftPages } from './leftPages'
import { isInSection } from '../utils/isInSection'

/**
 * Where a section of the menu (Songs: its list and its songs) was left, while
 * the page left there is still kept; undefined when it opens afresh. The one
 * with changes not saved comes first: nothing else leads back to them.
 */
export function leftAddressOf(section: string): ParsedLocation | undefined {
  const pages = [...leftPages].filter(
    ({ address }) => address && isInSection(address.pathname, section),
  )
  const page = pages.findLast((left) => left.hasUnsavedEditor) ?? pages.at(-1)
  return page?.address ?? undefined
}
