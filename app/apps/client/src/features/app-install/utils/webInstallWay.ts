import { type Device, storeOfDevice } from '~/features/app-banner/storeOfDevice'

/**
 * - `prompt`: the browser's own install prompt (Chrome, Edge, Android);
 * - `homeScreen`: Share, then Add to Home Screen (iPhone, iPad);
 * - `dock`: File › Add to Dock (Safari 17 and newer on a Mac).
 */
export type WebInstallWay = 'prompt' | 'homeScreen' | 'dock'

interface Browser extends Omit<Device, 'insideApp'> {
  /** The browser offered to install (installPromptStore). */
  canPrompt: boolean
}

/** Safari on a Mac says `Version/17.4 Safari/…`; Chrome, Edge and Firefox don't. */
const MAC_SAFARI = /Macintosh.*Version\/(\d+)[\d.]* Safari\//
const FIRST_SAFARI_WITH_DOCK = 17

/** How this browser installs the web app; null when it can't (Firefox, or installed). */
export function webInstallWay(browser: Browser): WebInstallWay | null {
  if (browser.canPrompt) return 'prompt'
  if (storeOfDevice({ ...browser, insideApp: false }) === 'appStore') {
    return 'homeScreen'
  }
  const safari = MAC_SAFARI.exec(browser.userAgent)
  if (safari && Number(safari[1]) >= FIRST_SAFARI_WITH_DOCK) return 'dock'
  return null
}
