import { isTauri } from '~/config'

/**
 * Whether this page is in front of its user: shown, and in the desktop app
 * also the active window (behind another app's window its page still reads
 * as visible).
 */
export const isPageInView = () =>
  document.visibilityState === 'visible' && (!isTauri() || document.hasFocus())
