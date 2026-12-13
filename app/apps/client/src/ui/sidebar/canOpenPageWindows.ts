import { isMobile } from '~/config'

/**
 * Whether this device can show a page in a window of its own: a computer,
 * not the phone app or a phone's browser, which have one screen.
 */
export function canOpenPageWindows(): boolean {
  return !isMobile() && window.matchMedia('(min-width: 768px)').matches
}
