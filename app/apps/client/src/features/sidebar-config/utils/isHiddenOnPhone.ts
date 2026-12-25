import { isMobile } from '~/config'
import type { SidebarMenuItem } from '../types'

/** Sites made for a computer's browser, whose own app a phone already has. */
const COMPUTER_ONLY_SITES = new Set(['web.whatsapp.com'])

/**
 * Whether this is the phone app and `item` a page it leaves out: a website
 * made for computers (WhatsApp Web). Only what the phone shows changes: the
 * page stays in the church's sidebar settings, and on the computer.
 */
export function isHiddenOnPhone(item: SidebarMenuItem): boolean {
  if (item.type !== 'custom' || !isMobile()) return false
  try {
    return COMPUTER_ONLY_SITES.has(new URL(item.url).hostname)
  } catch {
    return false
  }
}
