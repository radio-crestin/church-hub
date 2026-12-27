import type { ParsedLocation } from '@tanstack/react-router'

import { leftPages } from './leftPages'
import { isInSection } from '../utils/isInSection'

/**
 * Where a section of the menu (Songs: its list and its songs) was left, while
 * the page left there is still kept; undefined when it opens afresh.
 */
export function leftAddressOf(section: string): ParsedLocation | undefined {
  return [...leftPages]
    .map(({ address }) => address)
    .filter((address) => address !== null)
    .findLast(({ pathname }) => isInSection(pathname, section))
}
